# Benchmark results

These are local experiments with synthetic tickets. Upload tests use real OCR unless they explicitly say that the OCR work was simulated.

| If you want to see… | Open |
| --- | --- |
| An upload with real OCR and body timing | [Browser upload resizing](#browser-upload-resizing) |
| What happens when the OCR queue fills | [OCR under concurrent uploads](OVERLOAD.md) |
| An HTTPS upload in Wireshark | [Packet capture walkthrough](PACKETS.md) |
| Real packet loss and connection reuse | [Fresh TLS connections versus keep-alive](NETWORK.md) |
| Whether the cache saves provider calls | [Controlled results](#controlled-results) |

## Browser upload resizing

| Chromium upload mode | Median body size | Median body receive | Median pick-to-result | Correct stations |
| --- | ---: | ---: | ---: | ---: |
| Original | 32,341 B | 685 ms | 11.14 s | 6/7 |
| Resize preferred | 14,540 B | 300 ms | 5.07 s | 7/7 |

Chromium was limited to 48 KiB/s upstream. Server preview resizing was disabled to isolate the client change. Pick-to-result includes image preparation, transfer, and OCR. [Raw browser run](results/client-upload.json)

<details>
<summary>Reproduce the browser test</summary>

Use Python 3.12 with the app requirements, `httpx`, `fakeredis`, and preloaded EasyOCR weights. Use Chrome and a local Playwright installation. Start the fixture server from the repo root:

```sh
python benchmarks/client_upload_server.py /path/to/fixtures
```

Start Expo on port 18761 with `EXPO_PUBLIC_ROUTE_API_URL=http://127.0.0.1:18762`. Then run:

```sh
node benchmarks/client_upload.cjs /path/to/fixtures benchmarks/results/client-upload.json /path/to/planner.png
```

`PLAYWRIGHT_MODULE` can point to a separate local installation. Set `ROUTE_BENCH_RETRY_ONLY=1` for the original-image retry test or `ROUTE_BENCH_SCREENSHOT_ONLY=1` for a capture without timed trials.

</details>

## Bounded OCR pilot

The optional backend setting `ROUTE_OCR_MAX_EDGE=960` runs OCR on a smaller copy of large images and retries the original if it cannot resolve a route. It is disabled by default. It reduces work after the body arrives, so the upload size stays the same.

| CPU OCR path | Median | Correct stations |
| --- | ---: | ---: |
| Original 1440 × 880 images | 9.05 s | 5/6 |
| Preview | 4.38 s | 6/6 |

The six synthetic cases varied print size, tilt, blur, and compression. None of the preview scans needed a retry. A misread name can still map to a valid station, so the test is evidence of a speedup on these fixtures. [Raw OCR preview run](results/ocr-preview.json)

<details>
<summary>Reproduce the OCR preview test</summary>

```sh
python benchmarks/ocr_preview.py --max-edge 960 --output benchmarks/results/ocr-preview.json
```

</details>

## Controlled results

The cache study used actual loopback HTTP and Redis, with 8 ms of simulated OCR work and 120 ms per simulated provider attempt. Figures are medians of three trials.

| Scenario | Original | Concurrent and coalesced |
| --- | ---: | ---: |
| Mixed throughput | 31.4 req/s | 120.1 req/s |
| Mixed p95 | 949 ms | 399 ms |
| Warm-cache throughput | 59.0 req/s | 125.4 req/s |
| Warm-cache p95 | 374 ms | 521 ms |
| Both providers down | 0/20 usable routes | 20/20 usable routes |

The old handler serialized requests. In the **same concurrent handler**, 20 cold requests made 20 provider calls with coalescing disabled and one with it enabled. [Original](results/baseline.json) · [Concurrent and coalesced](results/improved.json) · [Coalescing disabled](results/no-coalescing.json)

<details>
<summary>Reproduce the historical cache benchmark</summary>

Use the published benchmark revision `2afe6c5` for the improved and coalescing-disabled variants. The current app also has OCR admission limits, which change the high-concurrency workload. Use Python 3.12 and install the app requirements plus `httpx pytest fakeredis`. In a separate terminal, start Redis:

```sh
docker run --rm --name route-benchmark-redis -p 127.0.0.1:16390:6379 redis:7.4.12-alpine
```

From the benchmark revision, export the original app and run both variants plus the ablation:

```sh
git archive --format=zip -o ../route-baseline.zip d907103
python -m zipfile -e ../route-baseline.zip ../route-baseline
python benchmarks/route_load.py --target ../route-baseline --variant baseline --redis-url redis://127.0.0.1:16390/15 --output benchmarks/results/baseline.json
python benchmarks/route_load.py --variant no-coalescing --redis-url redis://127.0.0.1:16390/15 --output benchmarks/results/no-coalescing.json
python benchmarks/route_load.py --redis-url redis://127.0.0.1:16390/15 --output benchmarks/results/improved.json
```

Warm and mixed scenarios ran 240 requests each with 20 closed-loop clients. Cold bursts and outage scenarios ran 20 requests each. Cache keys were isolated by scenario, except for the post-outage recovery check. Results were collected on Windows with Python 3.12.13 and Redis 7.4.12 on an AMD Ryzen 5 PRO 4650U.

</details>

## Real OCR on warm-cache uploads

Every warm request hit Redis and made zero provider calls. Warm p95 still reached **4.96 s** with four clients running actual EasyOCR, including time waiting for the shared reader. [Raw OCR load run](results/easyocr.json)

<details>
<summary>Reproduce the real OCR load test</summary>

Use the historical benchmark revision and Redis setup above. Initialize `easyocr.Reader(["en"], gpu=False, verbose=False)` to preload weights, then run:

```sh
python benchmarks/route_load.py --actual-ocr --requests 12 --concurrency 4 --redis-url redis://127.0.0.1:16390/15 --output benchmarks/results/easyocr.json
```

</details>
