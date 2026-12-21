"""Associate TShark TCP retransmission flags with measured client requests."""

import argparse
import json
import subprocess
from pathlib import Path

FIELDS = ("frame.number", "frame.time_epoch", "tcp.stream", "tcp.srcport", "tcp.dstport",
          "tcp.seq", "tcp.len", "tcp.analysis.rto")


def annotate(report, path, tshark):
    # TCP analysis flags are independently derived by Wireshark. A netem
    # drop counter also includes packets that cannot produce such a flag.
    results = {}
    port = report["tcp_port"]
    for name, profile in report["profiles"].items():
        args = [tshark, "-r", str(path / f"{name}.pcap"),
                "-Y", f"tcp.port == {port} && (tcp.analysis.retransmission || tcp.analysis.fast_retransmission)",
                "-T", "fields"]
        for field in FIELDS:
            args.extend(("-e", field))
        rows = []
        for line in subprocess.check_output(args, text=True, encoding="utf8").splitlines():
            frame, epoch, stream, src, dst, seq, length, rto = line.split("\t")
            epoch = float(epoch)
            client_port = int(src if int(dst) == port else dst)
            request = next((
                row for row in profile["records"]
                if row["local_port"] == client_port and row["epoch_start"] <= epoch <= row["epoch_end"]
            ), None)
            rows.append({
                "frame": int(frame), "tcp_stream": int(stream), "client_port": client_port,
                "direction": "client_to_server" if int(dst) == port else "server_to_client",
                "relative_seq": int(seq), "tcp_payload_bytes": int(length),
                "tshark_rto_ms": float(rto) * 1000 if rto else None,
                "request": {key: request[key] for key in (
                    "mode", "group", "request", "elapsed_ms", "tcp_ms", "upload_complete_ms"
                ) if key in request} if request else None,
            })
        results[name] = rows
    return results


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--capture-directory", required=True, type=Path)
    parser.add_argument("--tshark", default="tshark")
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    report = json.loads((args.capture_directory / "connection-netem.json").read_text(encoding="utf8"))
    findings = annotate(report, args.capture_directory, args.tshark)
    args.output.write_text(json.dumps(findings, indent=2) + "\n", encoding="utf8")
    print({profile: len(frames) for profile, frames in findings.items()})
