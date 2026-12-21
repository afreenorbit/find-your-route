# Find Your Route

Scan a Bengaluru metro ticket to extract its stations and get directions from the project’s metro map. The web planner also shows travel-cost and carbon comparisons.

[![Find Your Route showing a resized upload and its recognized stations](docs/screenshots/ticket-upload.png)](docs/screenshots/ticket-upload.png)

## How it works

1. The Expo app resizes large ticket images and uploads them to FastAPI.
2. EasyOCR reads the station names. The backend calculates same-line routes from the station data.
3. Redis reuses route guidance. OpenRouter or local Ollama can generate guidance, and the app can fall back to basic directions from the route data.

## What improved

| Change | What the experiment found |
| --- | --- |
| [Resize before uploading](benchmarks/README.md#browser-upload-resizing) | Median upload receive time fell from **685 to 300 ms**. OCR read both stations on **7 of 7** resized test tickets. |
| [Share concurrent cache misses](benchmarks/README.md#controlled-results) | A burst of 20 requests for one route made **1 provider call**, compared with **20** in the same concurrent handler with sharing disabled. |
| [Bound the OCR queue](benchmarks/OVERLOAD.md) | The first thread-backed health probe fell from **5.05 s to 37 ms** at the median. The service returned **30 retryable responses out of 36 uploads** to keep worker threads available. |
| [Measure connection reuse in Wireshark](benchmarks/NETWORK.md) | Under controlled delay and packet loss, median request time was **221 ms for fresh connections** and **73 ms with keep-alive**. |

Figures are from local controlled trials. [Browse the benchmark scripts, raw results, and screenshots](benchmarks/README.md).

## Run locally

Copy `.env.example` to `.env` and start Docker Compose:

```bash
docker compose up --build
```

Start the web client in a second terminal:

```bash
cd client
npm ci
npm run web
```

The API runs on [port 8000](http://localhost:8000/docs). Open the web address printed by Expo. Model credentials are optional for basic route guidance.

[Gemma 4 Challenge](https://dev.to/devteam/join-the-gemma-4-challenge-3000-prize-pool-for-ten-winners-23in) · MIT
