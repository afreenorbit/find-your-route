# Find-Your-Route
### *AI-Powered Multimodal Civic Transit Co-Pilot & Eco-Impact Dashboard*

[![Gemma 4 Challenge](https://img.shields.io/badge/DEV.to-Gemma_4_Challenge-blueviolet?style=for-the-badge)](https://dev.to/devteam/join-the-gemma-4-challenge-3000-prize-pool-for-ten-winners-23in)
[![License: MIT](https://img.shields.io/badge/License-MIT-teal.svg?style=for-the-badge)](https://opensource.org/licenses/MIT)

**Find-Your-Route** is a civic transit co-pilot for ticket OCR, route guidance, caching, and eco-impact comparison. It uses Google's **Gemma 4** models, Redis-backed caching, and a responsive dashboard.

[![Live planner after resizing and uploading a synthetic metro ticket, with both stations recognized](docs/screenshots/ticket-upload.png)](docs/screenshots/ticket-upload.png)

**What it does**

* Scan a physical ticket image.
* Extract and normalize station details with OCR preprocessing.
* Resize large ticket images before upload, with an original-image option and OCR retry.
* Generate route guidance with **Gemma 4**.
* Compare carbon impact and travel cost against other transport options.
* Fall back to local Ollama or directions generated from the station data.

The [reproducible backend benchmark](benchmarks/README.md) compares the original
pipeline, the updated pipeline, and the updated pipeline with request
coalescing disabled. It covers Redis cache behavior, concurrency, provider
outages, and a separate real-OCR run.

The [browser upload benchmark](benchmarks/README.md#browser-upload-resizing) measured 56% less median time to receive the multipart upload on seven synthetic tickets. [Wireshark packet views](benchmarks/PACKETS.md#results) show the TCP and TLS handshake and paced traffic in a separate capture.

The [OCR overload benchmark](benchmarks/OVERLOAD.md) shows how a bounded queue protects worker threads and signals retryable overload. The [isolated TCP/TLS benchmark](benchmarks/NETWORK.md) compares fresh connections and keep-alive on clean, delayed, and lossy links, with a Wireshark screenshot of a SYN retry.


```mermaid
graph TD
    A[Physical Ticket Upload] -->|react-native-image-picker| B[OCR Extraction Pipeline]
    B -->|FastAPI Preprocessing| C[Station Extractor / Normalization]
    C --> J[Calculate route from station data]
    J --> D{Redis cache hit?}
    D -->|Yes| E[Render UI response]
    D -->|No| I[Share simultaneous requests for this route]
    I --> F[OpenRouter guidance]
    F -->|API Congestion/Failure| G[Gemma 4 e2b Local Fallback]
    F -->|Generate Route Markdown| H[Store in Redis Cache]
    G -->|Model succeeds| H
    G -->|Local model unavailable| K[Basic directions from route data]
    K --> E
    H --> E
```

**Quick Start**

* Install Docker and Docker Compose. Model-generated guidance uses optional
  OpenRouter credentials or a reachable local Ollama instance. The backend can
  serve basic directions without either provider.
* Create a `.env` file in the root directory:

```
REDIS_HOST=redis
REDIS_PORT=6379
OPENROUTER_API_KEY=your_key_here
OPENROUTER_MODEL=google/gemma-4-31b-it:free
OLLAMA_BASE_URL=http://host.docker.internal:11434
OLLAMA_MODEL=gemma4:e2b
ROUTE_CACHE_TTL_SECONDS=3600
```

* Start the backend with FastAPI and Redis:

```bash
docker compose up --build
```

*Backend API will be live at `http://localhost:8000` with interactive Docs at `/docs`.*
* Run the web frontend:

```bash
cd client
npm install
npm run dev
```
*Frontend console will be live at `http://localhost:8081`.*

**License**

MIT © 2026 Find Your Route. Built for modern civic mobility.
