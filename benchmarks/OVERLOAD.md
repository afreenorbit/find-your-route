# OCR under concurrent uploads

The backend gives EasyOCR one slot and caps the number of uploads waiting for it. A full queue or expired wait returns **503** with `Retry-After: 2`. Redis and guidance calls run after the OCR slot is released.

## What changed under load

Three bursts of 12 uploads used the same synthetic image and real EasyOCR. Both variants had one reader and eight worker threads.

| Metric | Original | Bounded |
| --- | ---: | ---: |
| Successful scans | 36/36 | 6/36 |
| Retryable responses | 0 | 30 |
| Successful scan p95 | 12.05 s | 2.09 s |
| Body received to OCR start, p95 | 10.99 s | 0.98 s |
| First thread-backed health probe, median | 5.05 s | 36.7 ms |

The bounded version traded fewer completed scans for a more responsive worker pool. The original eventually finished every scan. The first scan after each burst still took about one second in both variants.

[![OCR overload benchmark showing completed scans, worker delay, and overload responses](../docs/screenshots/ocr-overload.png)](../docs/screenshots/ocr-overload.png)

[Raw baseline samples](results/ocr-overload-baseline.json) · [Raw bounded samples](results/ocr-overload-bounded.json)

<details>
<summary>Test settings, caveats, and reproduction</summary>

The test used three waiting places and a 1.5-second deadline. Production defaults allow four waiters per process and up to eight seconds of waiting. In the test, 24 requests hit the queue limit and six timed out. The median rejected response took roughly 100 ms. The guidance cache was warm and the provider was substituted locally. Every completed scan matched the expected stations.

Async health-probe p95 increased from 9.0 to 42.1 ms in this run. The first thread-backed probe is shown separately because a blocked probe sends no further requests until it returns. `/healthz` reports process liveness. The admission gate runs after HTTP multipart parsing. `metrics.ocr_queue_wait_sec` and the `ocr_queue` server timing distinguish admission wait from OCR.

Install the benchmark dependencies and preload EasyOCR weights before running:

```sh
git archive --format=zip -o ../overload-baseline.zip 6b2e18d
python -m zipfile -e ../overload-baseline.zip ../overload-baseline
python benchmarks/ocr_overload.py --target ../overload-baseline --variant baseline --output benchmarks/results/ocr-overload-baseline.json
python benchmarks/ocr_overload.py --target . --variant bounded --output benchmarks/results/ocr-overload-bounded.json
```

</details>
