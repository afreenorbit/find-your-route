"""Run inside an isolated Docker network namespace with netem on loopback."""

import argparse
import hashlib
import http.client
import json
import os
import random
import signal
import socket
import ssl
import subprocess
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from statistics import median
from tempfile import TemporaryDirectory
from time import perf_counter as now, sleep, time

PORT = 18444
PROFILES = {
    "clean": None,
    "delay_only": ["delay", "35ms"],
    "delay_and_loss": ["delay", "35ms", "loss", "2%", "seed", "61453"],
}


def tc(*args, check=True):
    return subprocess.run(["tc", *args], check=check, capture_output=True, text=True).stdout


class TimedConnection(http.client.HTTPConnection):
    def __init__(self, context):
        super().__init__("127.0.0.1", PORT, timeout=12)
        self.context = context

    def connect(self):
        start = now()
        super().connect()
        tcp_done = now()
        self.sock = self.context.wrap_socket(self.sock, server_hostname=self.host)
        self.setup = {"tcp_ms": (tcp_done - start) * 1000, "tls_ms": (now() - tcp_done) * 1000}
        self.local_port = self.sock.getsockname()[1]


class Upload(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def setup(self):
        # Match the no-delay sockets normally used by the application server.
        self.request.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
        super().setup()

    def log_message(self, *args):
        pass

    def do_POST(self):
        started = now()
        count = int(self.headers["Content-Length"])
        body = self.rfile.read(count)
        report = json.dumps({
            "bytes": len(body), "sha256": hashlib.sha256(body).hexdigest(),
            "server_body_ms": (now() - started) * 1000,
            "server_body_finished_epoch": time(),
        }).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(report)))
        self.end_headers()
        self.wfile.write(report)


def upload(connection, body, fresh):
    started, epoch = now(), time()
    new_socket = connection.sock is None
    if new_socket:
        connection.connect()
    local_port = connection.local_port
    send_started = time()
    connection.request("POST", "/bench/upload", body=body, headers={
        "Content-Type": "image/jpeg", "Connection": "close" if fresh else "keep-alive",
    })
    response = connection.getresponse()
    if response.status != 200:
        raise RuntimeError(f"Unexpected HTTP status {response.status}")
    report = json.loads(response.read())
    if len(body) != report["bytes"] or hashlib.sha256(body).hexdigest() != report["sha256"]:
        raise RuntimeError("Received image bytes did not match")
    return {
        "local_port": local_port, "epoch_start": epoch, "epoch_end": time(),
        "connection_opened": new_socket, "elapsed_ms": (now() - started) * 1000,
        "server_body_ms": report["server_body_ms"],
        "upload_complete_ms": (report["server_body_finished_epoch"] - epoch) * 1000,
        "request_to_body_done_ms": (report["server_body_finished_epoch"] - send_started) * 1000,
        **(connection.setup if new_socket else {}),
    }


def run_profile(context, body, directory, name, setting, groups, repetitions):
    tc("qdisc", "del", "dev", "lo", "root", check=False)
    if setting:
        tc("qdisc", "add", "dev", "lo", "root", "netem", *setting)
    logfile = directory / f"{name}-tcpdump.log"
    records = []
    with logfile.open("w") as log:
        capture = subprocess.Popen([
            "tcpdump", "-U", "-n", "-i", "lo", "-w", str(directory / f"{name}.pcap"),
            "tcp", "port", str(PORT),
        ], stderr=log)
        try:
            sleep(0.5)
            if capture.poll() is not None:
                raise RuntimeError(f"Could not start capture: {logfile.read_text()}")
            order = random.Random(20261221)
            for group in range(groups):
                variants = ["fresh", "keep_alive"]
                if order.random() < 0.5:
                    variants.reverse()
                for mode in variants:
                    connection = TimedConnection(context)
                    try:
                        for index in range(repetitions):
                            if mode == "fresh":
                                connection.close()
                            record = upload(connection, body, fresh=mode == "fresh")
                            records.append({"group": group, "mode": mode, "request": index, **record})
                    finally:
                        connection.close()
            sleep(0.3)
        finally:
            capture.send_signal(signal.SIGINT)
            capture.wait(timeout=5)
    return {
        "qdisc": tc("-s", "qdisc", "show", "dev", "lo"),
        "records": records,
        "summary": {
            mode: {
                "requests": len(items),
                "connections": sum(row["connection_opened"] for row in items),
                "total_p50_ms": median(row["elapsed_ms"] for row in items),
                "total_p95_ms": sorted(row["elapsed_ms"] for row in items)[round((len(items) - 1) * 0.95)],
                "upload_complete_p50_ms": median(row["upload_complete_ms"] for row in items),
                "request_to_body_done_p50_ms": median(row["request_to_body_done_ms"] for row in items),
                "tcp_p50_ms": median(row["tcp_ms"] for row in items if "tcp_ms" in row),
                "tls_p50_ms": median(row["tls_ms"] for row in items if "tls_ms" in row),
            } for mode in ("fresh", "keep_alive")
            for items in [[row for row in records if row["mode"] == mode]]
        },
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--image", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--groups", type=int, default=3)
    parser.add_argument("--repetitions", type=int, default=8)
    args = parser.parse_args()
    if args.groups < 1 or args.repetitions < 2:
        parser.error("Use at least one group with two requests.")
    # Deliberately fail closed outside a loopback-only namespace.
    if set(os.listdir("/sys/class/net")) != {"lo"}:
        raise RuntimeError("Run this benchmark in a disposable Docker container with --network none.")
    args.output.mkdir(parents=True, exist_ok=True)
    body = args.image.read_bytes()
    subprocess.run(["ethtool", "-K", "lo", "gro", "off", "gso", "off", "tso", "off"], check=True)
    with TemporaryDirectory() as temporary:
        certificate = Path(temporary) / "cert.pem"
        key = Path(temporary) / "key.pem"
        subprocess.run([
            "openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1",
            "-subj", "/CN=127.0.0.1", "-addext", "subjectAltName=IP:127.0.0.1",
            "-keyout", str(key), "-out", str(certificate),
        ], check=True, capture_output=True)
        server = ThreadingHTTPServer(("127.0.0.1", PORT), Upload)
        server_context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        server_context.load_cert_chain(certificate, key)
        server.socket = server_context.wrap_socket(server.socket, server_side=True)
        client_context = ssl.create_default_context(cafile=str(certificate))
        worker = threading.Thread(target=server.serve_forever, daemon=True)
        worker.start()
        try:
            results = {}
            for name, setting in PROFILES.items():
                results[name] = run_profile(
                    client_context, body, args.output, name, setting, args.groups, args.repetitions,
                )
                print(name, results[name]["summary"], flush=True)
        finally:
            tc("qdisc", "del", "dev", "lo", "root", check=False)
            server.shutdown()
            server.server_close()
    (args.output / "connection-netem.json").write_text(json.dumps({
        "image_bytes": len(body), "tcp_port": PORT, "profiles": results,
        "tls": "locally trusted test certificate, HTTP/1.1",
        "server_tcp_nodelay": True,
    }, indent=2) + "\n", encoding="utf8")


if __name__ == "__main__":
    main()
