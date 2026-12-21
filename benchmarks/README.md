# Route pipeline benchmark

The separate [TCP and TLS ticket upload study](PACKETS.md) includes a Wireshark capture walkthrough and an upload size comparison.

- [OCR overload and queue deadlines](OVERLOAD.md)
- [Fresh TLS connections versus keep-alive with real packet loss](NETWORK.md)

## Bounded OCR pilot

`ROUTE_OCR_MAX_EDGE=960` enables a backend preview for larger ticket images. EasyOCR first reads a resized copy. If the preview cannot produce a route in the station data, the service retries with the original image. Images already within the size limit go directly to the existing OCR path. The response records the selected path in `metrics.ocr_path`, and the OCR timer includes preview generation and any retry.

```sh
python benchmarks/ocr_preview.py --max-edge 960 --output benchmarks/results/ocr-preview.json
```

The comparison warms one CPU reader, alternates which path runs first, and checks the exact station pair on six generated tickets. Cases vary font size, tilt, blur, and compression. The default setting is zero, which leaves the existing path enabled until the preview has been tested against a diverse set of real tickets. An incorrect station that still exists in the dataset can pass the route check. The backend optimization reduces OCR work after upload and leaves the existing upload size unchanged.

| OCR path | Median CPU OCR latency | Correct station pairs |
| --- | ---: | ---: |
| Original 1440 × 880 images | 9.05 s | 5/6 |
| Preview bounded to 960 pixels | 4.38 s | 6/6 |

The median fell 52% in the [raw run](results/ocr-preview.json). The original-size pass missed the source station on the small-print, skewed ticket. The preview read both stations. None of these six preview passes needed a retry, so the performance table does not quantify fallback cost. The backend tests cover the retry path.

## Browser upload resizing

The Expo client compresses a large selected image to JPEG and fits its longest edge within 960 pixels. The browser retains the original when the encoded JPEG would be as large or larger. An OCR error on the resized upload triggers one original-image retry. The upload card also offers an explicit original-image switch.

| Chromium upload mode | Median multipart bytes | Median server body receive | Median pick-to-result | Correct station pairs |
| --- | ---: | ---: | ---: | ---: |
| Original file | 32,341 | 685 ms | 11.14 s | 6/7 |
| Resize preferred | 14,540 | 300 ms | 5.07 s | 7/7 |

The [paired browser run](results/client-upload.json) used seven synthetic tickets and a Chromium upload limit of 48 KiB/s. The client sent each original file in full, confirmed by comparing its size to the observed multipart bytes. The timing starts after request headers arrive at the server and ends at the last request body frame. Pick-to-result also includes image preparation, OCR, and displaying results. The server OCR preview optimization was disabled, and real OCR ran on CPU with deterministic guidance. This run does not estimate production traffic or device performance.

For reproduction, install the app and benchmark dependencies described below and use a local Chrome installation plus Playwright. Start `python benchmarks/client_upload_server.py /path/to/fixtures` from the backend root. Set the Expo client's `EXPO_PUBLIC_ROUTE_API_URL` to `http://127.0.0.1:18762` and start the web app on port 18761. Run:

```sh
node benchmarks/client_upload.cjs /path/to/fixtures benchmarks/results/client-upload.json /path/to/planner.png
```

`PLAYWRIGHT_MODULE` can point to an external local installation of Playwright. Use `ROUTE_BENCH_RETRY_ONLY=1` to check the original retry after a controlled first-response failure and `ROUTE_BENCH_SCREENSHOT_ONLY=1` to capture a correctly recognized route separately from the timed trials.

This benchmark measures multipart ticket requests over loopback TCP with one Uvicorn worker, a separate async HTTP client, and a real Redis 7.4.12 process. It compares the original route service, the improved service, and the improved service with same-key request coalescing disabled. The controlled run injects 8 ms of OCR work and 120 ms per provider attempt. It exercises the real HTTP route, parsing, deterministic route selection, cache client, and Redis. Stubbed provider calls run locally and cost nothing.

## Reproduce

Use Python 3.12 and install the app dependencies, plus the benchmark/test dependencies.

```sh
python -m pip install -r requirements.txt
python -m pip install httpx pytest fakeredis
docker run --rm --name route-benchmark-redis -p 127.0.0.1:16390:6379 redis:7.4.12-alpine
```

Run Redis in a dedicated terminal. To prepare the original source, export `d9071035fae822f3be717769697c8cadd3dde52c` to a separate directory. Run the driver from the updated checkout. The Redis URI is optional for lightweight checks with the TCP emulator, but the published benchmark used actual Redis.

```sh
git archive --format=zip -o ../route-baseline.zip d9071035fae822f3be717769697c8cadd3dde52c
python -m zipfile -e ../route-baseline.zip ../route-baseline
python benchmarks/route_load.py --target ../route-baseline --variant baseline --redis-url redis://127.0.0.1:16390/15 --output benchmarks/results/baseline.json
python benchmarks/route_load.py --variant no-coalescing --redis-url redis://127.0.0.1:16390/15 --output benchmarks/results/no-coalescing.json
python benchmarks/route_load.py --redis-url redis://127.0.0.1:16390/15 --output benchmarks/results/improved.json
```

For the CPU OCR run, first populate the local EasyOCR model cache by initializing `easyocr.Reader(["en"], gpu=False, verbose=False)`, then run:

```sh
python benchmarks/route_load.py --actual-ocr --requests 12 --concurrency 4 --redis-url redis://127.0.0.1:16390/15 --output benchmarks/results/easyocr.json
python -m pytest -q
```

Each controlled variant ran three trials. Warm and mixed scenarios each used 240 requests and 20 closed-loop clients. The mixed workload selected a hot route with 80% probability using a fixed seed. Burst and outage scenarios used 20 requests each. A cache namespace is isolated between scenarios except for the recovery check, which deliberately reuses the preceding outage's key. The baseline is executed through its original upload handler and cache calls. The ablation changes only the coordination step in the updated service.

CPU was AMD Ryzen 5 PRO 4650U on Windows, with Python 3.12.13, Redis 7.4.12 through Docker, FastAPI 0.168.3, and Uvicorn 0.58.0. The OCR runs used EasyOCR 1.7.2 with two PyTorch CPU threads and synthetic PNG tickets; they do not establish recognition accuracy over real tickets. Raw per-trial outcomes, provider calls, and client latencies are in `results/`.

## Controlled results

The table reports medians across three trials. Latency entries are medians of trial p95s.

| Scenario | Baseline | Improved | What changed |
| --- | ---: | ---: | --- |
| Mixed throughput | 31.4 req/s | 120.1 req/s | Worker threads overlap independent requests |
| Mixed p95 | 949 ms | 399 ms | Lower queueing in the mixed workload |
| Warm throughput | 59.0 req/s | 125.4 req/s | More work completes concurrently |
| Warm p95 | 374 ms | 521 ms | The gain in warm throughput came with a worse observed p95 |
| Cold same-key burst p95 | 499 ms | 226 ms | Followers can receive the leader's result together |
| Both providers down | 0 of 20 usable routes | 20 of 20 usable routes | Deterministic guidance remains available |

The original serial route made one provider call in the cold burst because other requests waited behind the first one. Removing the event-loop bottleneck without coalescing caused 20 provider calls. With coalescing enabled, the same concurrent handler made one call in each trial. In mixed traffic, it made 29 cloud calls per trial, compared with 48–49 with coalescing disabled. With both providers down, the improved pipeline made one attempt per provider for the 20 overlapping calls. The next request reached the recovered primary and did not receive cached deterministic guidance.

The timings describe a local, controlled workload with stubbed providers. They include HTTP and Redis on this machine. They do not measure public network latency, actual OpenRouter or Ollama response times, multiple workers, or production traffic. The cold-burst ablation establishes duplicate-call prevention within one backend process.

## Real OCR

With the actual shared EasyOCR reader, all 36 warm requests and 12 cold-burst requests extracted the intended station pair. The warm p95 was 4.96 s and reported median OCR time was 4.17 s, using the median across trial summaries. Reported OCR time includes waiting for the reader lock. Every warm request hit Redis and made zero provider calls. The warm p95 ranged from 4.66 to 8.49 s across trials, so the median is a description of this narrow synthetic run. Caching guidance skips inference but each upload still incurs OCR.
