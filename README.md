# Find-Your-Route
### *AI-Powered Multimodal Civic Transit Co-Pilot & Eco-Impact Dashboard*

[![Gemma 4 Challenge](https://img.shields.io/badge/DEV.to-Gemma_4_Challenge-blueviolet?style=for-the-badge)](https://dev.to/devteam/join-the-gemma-4-challenge-3000-prize-pool-for-ten-winners-23in)
[![License: MIT](https://img.shields.io/badge/License-MIT-teal.svg?style=for-the-badge)](https://opensource.org/licenses/MIT)

**Find-Your-Route** is a civic transit co-pilot for ticket OCR, route guidance, caching, and eco-impact comparison. It uses Google's **Gemma 4** models, Redis-backed caching, and a responsive dashboard.

**What it does**

* Scan a physical ticket image.
* Extract and normalize station details with OCR preprocessing.
* Generate route guidance with **Gemma 4**.
* Compare carbon impact and travel cost against other transport options.
* Use local Ollama fallback when online API access is unavailable.


```mermaid
graph TD
    A[Physical Ticket Upload] -->|react-native-image-picker| B[OCR Extraction Pipeline]
    B -->|FastAPI Preprocessing| C[Station Extractor / Normalization]
    C -->|Check Redis Cache| D{Cache Hit?}
    D -->|Yes: sub-second| E[Render UI Response]
    D -->|No: Cache Miss| F[Gemma 4 31B Dense Primary]
    F -->|API Congestion/Failure| G[Gemma 4 e2b Local Fallback]
    F -->|Generate Route Markdown| H[Store in Redis Cache]
    G -->|Generate Route Markdown| H
    H --> E
```

**Quick Start**

* Prerequisites: Docker, Docker Compose, and either an OpenRouter API key or a local Ollama `gemma4`.
* Create a `.env` file in the root directory:

```
REDIS_HOST=redis
REDIS_PORT=6379
OPENROUTER_API_KEY=your_key_here
OPENROUTER_MODEL=google/gemma-4-31b-it:free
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
