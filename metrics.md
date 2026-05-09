| Metric              | Cold Start | Warm Start |
| ------------------- | ---------- | ---------- |
| Total Duration      | ~30.0s     | ~11.7s     |
| Model Load Duration | ~15.3s     | ~0.79s     |
| Inference Duration  | ~13.5s     | ~10.5s     |
| Prompt Tokens       | 17         | 17         |
| Generated Tokens    | 189        | 138        |


v1 : Baseline Multimodal Inference Pipeline
Request
 ↓
FastAPI
 ↓
Image Upload
 ↓
Gemma Vision
 ↓
Response

| Metric               | Value                 |
| -------------------- | --------------------- |
| Total API Latency    | ~79.5s                |
| Model Load           | ~0.8s                 |
| Multimodal Inference | ~34.6s                |
| OCR                  | implicit inside Gemma |
| Retrieval            | none                  |
| Cache                | none                  |
| Async Inference      | none                  |
| Concurrency          | none                  |


v2 : Lightweight RAG + Backend Route Retrieval

Request
 ↓
FastAPI
 ↓
Image Upload
 ↓
Gemma Vision
 ↓
Python Route Retrieval
 ↓
Compact Context Injection
 ↓
Gemma Travel Guidance
 ↓
Response

| Metric               | Value                        |
| -------------------- | ---------------------------- |
| Total API Latency    | ~97.5s                       |
| Retrieval Time       | ~0s                          |
| LLM Init             | ~0.5s                        |
| Multimodal Inference | ~97s                         |
| Retrieval            | deterministic Python lookup  |
| OCR                  | implicit inside Gemma Vision |
| Cache                | none                         |
| Concurrency          | none                         |

Backend retrieval optimization reduced prompt complexity,
but multimodal vision inference remained the dominant bottleneck.