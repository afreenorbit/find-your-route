# TCP and TLS ticket upload study

The client sent synthetic ticket JPEGs to `https://127.0.0.1:18444/route/image` over HTTP/1.1 and a locally trusted test certificate. A port-scoped Npcap capture on loopback recorded TCP and TLS. The backend ran actual EasyOCR on CPU. The benchmark primed guidance once and used a local cache double. It never submitted a real ticket or called a paid API. The production endpoint exposes OCR, route lookup, guidance, and total pipeline durations through `Server-Timing` and its existing JSON metrics.

The latency reports distinguish time receiving the body after request headers, time from last body chunk until response headers, and overall client time. The server body timer starts after HTTP headers arrive, so it excludes TCP and TLS connection setup. Wireshark identifies fresh TCP/TLS connections and reuse separately. Large captured records can reflect loopback buffering and aggregation. They cannot be interpreted as internet packet sizes.

## Reproduce

1. Install the [benchmark dependencies](README.md) and preload EasyOCR's English detection and recognition weights. Generate a short-lived self-signed test certificate in a temporary directory with a subject alternative name for `127.0.0.1`. The benchmark trusts that supplied certificate and makes no changes to system trust.
2. Run `dumpcap -D` to find the **Adapter for loopback traffic capture**. In a separate terminal, run the following with its index. Start the capture before the benchmark and stop it when the benchmark finishes.

```sh
dumpcap -i LOOPBACK_INDEX -f "tcp port 18444 and host 127.0.0.1" -w find-your-route-packets.pcapng
```

3. Run the benchmark and summarize the capture.

```sh
python benchmarks/packet_upload.py --certificate local-cert.pem --key local-key.pem --port 18444 --samples 3 --output benchmarks/results/packet-upload.json
python benchmarks/summarize_packets.py --capture find-your-route-packets.pcapng --benchmark benchmarks/results/packet-upload.json --output benchmarks/results/packet-frames.json
```

The paced profile writes the multipart body in chunks at approximately 128 KiB/s. It does not inject delay into the network, drop packets, or emulate a mobile carrier. Inspect retransmission flags as a capture diagnostic only. This experiment uses one generated ticket layout, two sizes, and three serial requests per condition. It tests that OCR still finds the intended stations in this fixture.

## Results

| Image | JPEG bytes | Unpaced body receive | Paced body receive | Paced OCR | Paced client total |
| --- | ---: | ---: | ---: | ---: | ---: |
| Full | 125,845 | 1.20 ms | 970 ms | 8.38 s | 9.36 s |
| Resized | 42,624 | 0.74 ms | 339 ms | 2.31 s | 2.66 s |

Times are medians of three serial requests per condition on one Windows machine. All twelve measured requests recognized the correct station pair. At the paced rate, the 66% smaller JPEG took 65% less time for the server to receive. Median client time also fell because resizing reduced OCR processing on this ticket. These results support testing a resize option against a more varied ticket set before using it as the production default.

The capture recorded 237 frames across five TCP streams, including the OCR warm-up. Each measured condition opened one TLS connection and reused it for two further uploads. TShark flagged zero retransmissions in the capture. Measured client TCP payload was 126,489 bytes for a reused full-size paced upload and 43,160 bytes for a reused resized paced upload. These are TCP payload bytes and include TLS and HTTP overhead.

The handshake screenshot shows SYN, SYN/ACK, ACK, then TLS Client Hello and Server Hello on one stream. The second screenshot shows successive client-to-server records on the paced stream, with several adjacent data frames spaced around 125 ms apart.

[Request timings](results/packet-upload.json) · [Packet counts and stream mapping](results/packet-frames.json)

[![Wireshark with enlarged packet rows showing the TCP and TLS handshake](wireshark-handshake.png)](wireshark-handshake.png)

[![Wireshark with enlarged columns showing paced client-to-server TLS records](wireshark-paced-upload.png)](wireshark-paced-upload.png)
