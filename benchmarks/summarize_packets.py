"""Summarize real TLS packet evidence alongside the upload benchmark JSON."""

import argparse
import json
import subprocess
from pathlib import Path

FIELDS = (
    "frame.time_epoch", "frame.len", "tcp.stream", "tcp.srcport", "tcp.dstport",
    "tcp.len", "tcp.flags.syn", "tcp.flags.ack", "tls.handshake.type",
    "tcp.analysis.retransmission", "tcp.analysis.fast_retransmission",
    "tcp.analysis.spurious_retransmission",
)


def summarize(capture, benchmark, tshark):
    port = benchmark["port"]
    args = [tshark, "-r", str(capture), "-d", f"tcp.port=={port},tls",
            "-Y", f"tcp.port == {port}", "-T", "fields"]
    for field in FIELDS:
        args.extend(("-e", field))
    output = subprocess.check_output(args, text=True, encoding="utf-8")
    frames = [
        dict(zip(FIELDS, line.split("\t"), strict=True))
        for line in output.splitlines()
    ]

    def retransmitted(frame):
        return any(frame[field] for field in FIELDS[-3:])

    streams = {}
    for frame in frames:
        stream = streams.setdefault(frame["tcp.stream"], [])
        stream.append(frame)
    handshakes = []
    for number, stream in streams.items():
        def first(predicate):
            return next((float(frame["frame.time_epoch"]) for frame in stream if predicate(frame)), None)

        syn = first(lambda frame: frame["tcp.flags.syn"] == "1" and frame["tcp.flags.ack"] == "0")
        syn_ack = first(lambda frame: frame["tcp.flags.syn"] == "1" and frame["tcp.flags.ack"] == "1")
        client_hello = first(lambda frame: "1" in frame["tls.handshake.type"].split(","))
        server_hello = first(lambda frame: "2" in frame["tls.handshake.type"].split(","))
        handshakes.append({
            "tcp_stream": int(number),
            "syn_to_synack_ms": (syn_ack - syn) * 1000 if None not in (syn, syn_ack) else None,
            "client_to_server_hello_ms": (
                (server_hello - client_hello) * 1000
                if None not in (client_hello, server_hello) else None
            ),
        })
    requests = []
    for request in benchmark["requests"]:
        observed = [
            frame for frame in frames if request["start_epoch"] <= float(
                frame["frame.time_epoch"]
            ) <= request["end_epoch"] and frame["tcp.dstport"] == str(port)
        ]
        if not observed:
            raise ValueError(f"No client packets for {request['id']}; check capture duration.")
        observed_streams = {frame["tcp.stream"] for frame in observed if int(frame["tcp.len"]) > 0}
        if len(observed_streams) != 1:
            raise ValueError(f"Multiple TCP streams for {request['id']}.")
        stream = observed_streams.pop()
        observed = [frame for frame in observed if frame["tcp.stream"] == stream]
        requests.append({
            "id": request["id"],
            "tcp_stream": int(stream),
            "client_capture_bytes": sum(int(frame["frame.len"]) for frame in observed),
            "client_tcp_payload_bytes": sum(int(frame["tcp.len"]) for frame in observed),
            "client_tcp_retransmissions": sum(retransmitted(frame) for frame in observed),
            "fresh_connection": request["fresh_connection"],
        })
    return {
        "frames_on_port": len(frames),
        "stream_count_includes_warmup": len(streams),
        "client_hellos": sum(
            "1" in frame["tls.handshake.type"].split(",") for frame in frames
        ),
        "retransmissions": sum(retransmitted(frame) for frame in frames),
        "handshakes": handshakes,
        "requests": requests,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--capture", type=Path, required=True)
    parser.add_argument("--benchmark", type=Path, required=True)
    parser.add_argument("--tshark", default="tshark")
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    benchmark = json.loads(args.benchmark.read_text(encoding="utf-8"))
    report = summarize(args.capture, benchmark, args.tshark)
    args.output.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, indent=2))
