# Fresh TLS connections versus keep-alive

The benchmark uploaded the same 42,624-byte synthetic ticket over HTTPS into a transport-only HTTP/1.1 endpoint. It verified the original bytes at the server. A disposable Docker network namespace with `--network none` had only loopback. Linux netem applied 35 ms of delay per outgoing packet in the delayed profiles and 2% configured random packet loss with seed 61453 in the lossy profile. Both client and server used TCP_NODELAY. Each condition ran 24 requests per mode in three groups, with eight uploads per keep-alive connection. TCP and TLS setup, body completion and total time were measured separately. OCR was excluded to isolate transport. The [OCR experiment](OVERLOAD.md) measures that stage directly.

| Link | Fresh total p50 / p95 | Keep-alive total p50 / p95 | Fresh upload complete p50 | Keep-alive upload complete p50 |
| --- | ---: | ---: | ---: | ---: |
| Clean | 7.27 / 8.77 ms | 2.11 / 6.85 ms | 5.93 ms | 1.09 ms |
| 35 ms each direction | 218 / 220 ms | 72 / 217 ms | 182 ms | 36 ms |
| 35 ms each direction, 2% configured loss | 221 / 1,219 ms | 73 / 224 ms | 185 ms | 37 ms |

“Upload complete” is measured from the start of the client operation until the last body byte is available to the server. It includes setup when a new socket is opened. Under delay and loss the median request-to-body interval after connection setup was about 38 ms in fresh mode and 37 ms with keep-alive, while a fresh TCP connection and TLS handshake typically added about 146 ms. All requests delivered the correct bytes. Fresh mode opened 24 connections per profile and reuse opened three. This is a small controlled loopback sample, with its own MTU and stack settings. It does not characterize a physical mobile network.

Netem recorded **13 dropped packets** in the lossy profile. TShark marked **seven retransmission frames** in its capture. Those counts measure different things. In the Wireshark excerpt below, frame 104 is the first SYN and frame 106 is the retry **1.004 s** later. The TCP stage for that exact fresh request took **1.072 s** and the total took **1.219 s**. Its TLS stage took **73 ms**. The trace locates the long delay before TLS and before the server began reading the JPEG.

[![Wireshark view of stream 2 showing its SYN retransmission and its later TLS handshake](../docs/screenshots/netem-syn-retry.png)](../docs/screenshots/netem-syn-retry.png)

## Reproduce

Generate the synthetic JPEG using `dict(images())["resized"]` from `benchmarks/packet_upload.py`. Put it and `network/connection_bench.py` in a scratch directory. Build the local tooling image and run the benchmark from that scratch directory.

```sh
docker build -t route-netem -f benchmarks/network/Dockerfile benchmarks/network
docker run --rm --network none --cap-add NET_ADMIN -v "$PWD:/bench" -w /bench route-netem python connection_bench.py --image synthetic-ticket.jpg --output captures
```

The benchmark checks that loopback is the only interface before altering its queue discipline. Run `python benchmarks/network/annotate_netem.py --capture-directory captures --output netem-frames.json` from the repo with TShark available. The [connection measurements](results/connection-netem.json) and [frame annotations](results/netem-frames.json) contain the reported values and per-request details.
