
# Find-Your-Route

Edge-oriented transit assistant backend : OCR → LLM route reasoning with Redis caching and local fallback.

What I implemented
- **API**: FastAPI `POST /analyze-ticket` (image upload) returning `source`, `destination`, `ocr_text`, `provider`, `cache_hit`
- **OCR pipeline**: preprocessing + extraction and structured parser for station normalization (app/routes/analyze.py, app/data.json)
- **LLM orchestration**: OpenRouter primary + automatic Ollama fallback (app/services/fallback_service.py)
- **Caching**: Redis-backed normalized-key cache with hit/miss metrics
- **Benchmarks & metrics**: timing, provider selection, cache statistics (services/benchmark_service.py, utils/timer.py).
- **Dockerized**: `Dockerfile` + `docker-compose.yaml` for app + redis

Quick start
1. Create `.env` with `OPENROUTER_API_KEY`, `REDIS_HOST`, `REDIS_PORT`, `OLLAMA_BASE_URL`.
2. Run:

```bash
docker compose up --build
```

Notes
- Endpoint and service implementations live under `app/` and `app/services/`.
- Focused on reproducible local deploys and deterministic fallback behavior.

License: MIT

Key metrics
- Cold start total duration: ~30.0s; Warm start: ~11.7s.
- v3 (OCR + Redis + OpenRouter): total API latency - cache miss ~11.5s, cache hit ~1.8s.
- Breakdown: LLM inference ~8.0s; OCR ~1.6s.
