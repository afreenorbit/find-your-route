# OCR backpressure under concurrent upload

The upload endpoint reserves the single OCR reader before entering the shared worker pool. At most four uploads can wait per process by default, and a queued upload can wait up to eight seconds. Excess arrivals or expired waits return HTTP 503 with `Retry-After: 2`. The HTTP handler releases the slot before cache lookup or guidance generation. `metrics.ocr_queue_wait_sec` and `Server-Timing: ocr_queue` distinguish waiting from OCR.

## Before and after

Three bursts of 12 simultaneous uploads against real FastAPI and EasyOCR on localhost. Both variants used one OCR reader, an eight-thread limit, the same synthetic ticket and a warm guidance cache with a provider substitute. The bounded test used three waiting places and a 1.5-second wait limit to exercise both overload outcomes. Every successful response and recovery request matched the expected stations.

| Measured outcome | Original | Bounded |
| --- | ---: | ---: |
| Successful scans | 36/36 | 6/36 |
| HTTP 503 with retry hint | 0 | 30 |
| Accepted request p95 | 12.05 s | 2.09 s |
| Body received to OCR reader start, p95 | 10.99 s | 0.98 s |
| First thread-backed health probe in each burst, median | 5.05 s | 36.7 ms |
| All async health probes, p95 | 9.0 ms | 42.1 ms |
| Burst settlement, median | 12.31 s | 2.16 s |
| First scan after the burst, median | 1.02 s | 0.99 s |

The bounded service returned 24 immediate capacity rejections and six queue timeouts. The median rejected response was about 100 ms. The original accepted all work and completed it eventually, while the bounded variant protected the worker pool by completing fewer scans during this burst. The async liveness probe remained responsive in both runs and its measured p95 increased. Pooled worker-probe percentiles can hide the first stall because a blocked probe sends no more probes until it returns, so the first probe is shown explicitly. `/healthz` checks process liveness and does not assert remaining OCR capacity. Upload bodies have already passed multipart parsing when they reach the admission gate.

[![OCR overload benchmark comparing completed scans, worker delay, and rejections](../docs/screenshots/ocr-overload.png)](../docs/screenshots/ocr-overload.png)

## Reproduce

With the app and test dependencies available and EasyOCR weights preloaded, export baseline commit `6b2e18d` to a separate directory. Use one process per variant so both load their own app code.

```sh
git archive --format=zip -o ../overload-baseline.zip 6b2e18d
python -m zipfile -e ../overload-baseline.zip ../overload-baseline
python benchmarks/ocr_overload.py --target ../overload-baseline --variant baseline --output benchmarks/results/ocr-overload-baseline.json
python benchmarks/ocr_overload.py --target . --variant bounded --output benchmarks/results/ocr-overload-bounded.json
```

The [baseline samples](results/ocr-overload-baseline.json) and [bounded samples](results/ocr-overload-bounded.json) include per-request status and body-to-reader timing, separate health probes, and the first successful request after each burst.
