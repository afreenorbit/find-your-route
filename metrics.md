| Metric              | Cold Start | Warm Start |
| ------------------- | ---------- | ---------- |
| Total Duration      | ~30.0s     | ~11.7s     |
| Model Load Duration | ~15.3s     | ~0.79s     |
| Inference Duration  | ~13.5s     | ~10.5s     |
| Prompt Tokens       | 17         | 17         |
| Generated Tokens    | 189        | 138        |

--- 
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

---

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

---

v3 : Text-only Route Reasoning + In-Memory Cache

Request
 ↓
FastAPI
 ↓
Backend Route Retrieval
 ↓
Cache Check
 ↓
(if miss)
Gemma Text Reasoning
 ↓
Store Response
 ↓
Response

(if hit)
 ↓
Return Cached Response

| Metric              | Cache Miss                  | Cache Hit |
| ------------------- | --------------------------- | --------- |
| Total API Latency   | ~37.3s                      | ~0.0s     |
| Retrieval Time      | ~0s                         | ~0s       |
| LLM Init            | reused global instance      | skipped   |
| Text-only Inference | ~37.3s                      | skipped   |
| Route Retrieval     | deterministic Python lookup | cached    |
| OCR                 | none                        | none      |
| Cache               | in-memory Python dictionary | local hit |
| Async Inference     | none                        | none      |
| Concurrency         | none                        | none      |

Removing multimodal image inference significantly reduced latency,
while response caching eliminated repeated LLM inference cost
for identical route queries

--- 

v3 update : Text-only Route Reasoning + Redis Cache

Request
↓
FastAPI
↓
Backend Route Retrieval
↓
Redis Cache Check
↓
(if miss)
Gemma Text Reasoning
↓
Store Response in Redis
↓
Response

(if hit)
↓
Return Cached Response

| Metric              | Cache Miss                  | Cache Hit      |
| ------------------- | --------------------------- | -------------- |
| Total API Latency   | ~57.3s                      | ~0.24s         |
| Retrieval Time      | ~0s                         | cached         |
| LLM Init            | reused global instance      | skipped        |
| Text-only Inference | ~55.6s                      | skipped        |
| Route Retrieval     | deterministic Python lookup | cached         |
| OCR                 | none                        | none           |
| Cache Backend       | Redis                       | persistent hit |
| Async Inference     | none                        | none           |
| Concurrency         | none                        | none           |