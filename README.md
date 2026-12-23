# AgriWaste AI

**Transforming Waste into Wealth.** A responsive agricultural waste management demonstration with a React/Vite frontend and a server-side Express/Groq API.

## Configure Groq

1. Create a Groq API key at https://console.groq.com/keys and put it in `backend/.env` as `GROQ_API_KEY=...`. Never put it in frontend variables or commit the file.
2. Set `GROQ_MODEL` to an active chat model available to your account. If it is blank, the backend fetches the authenticated account's model list and selects a listed text-chat model at runtime; the connection test then verifies it with an actual completion.
3. `.env.example` and `backend/.env.example` contain blank placeholders only. No API key belongs in either file.

## Deploy on Vercel

The Vite frontend is deployed as static assets. `vercel.json` rewrites `/api/*` to the root `api/index.js` Vercel Function, which forwards requests to the existing Express app while restoring the original API path. Do not rely on `npm start` or uploading `backend/.env` for Vercel's serverless runtime. Add `GROQ_API_KEY` (and optionally `GROQ_MODEL`) in the Vercel project's Environment Variables for each environment you deploy (Production, Preview, and Development as needed), then redeploy. The key must not use a `VITE_` prefix. `GET /api/health` reports whether a non-placeholder key is available; `GET /api/ai/test` verifies the actual Groq request. Chat is available at the existing `POST /api/ai/chat` path and the compatible alias `POST /api/chat`.

## Run locally

Use two terminals from the project root:

- Backend: `npm run dev:server`
- Frontend: `npm run dev`

The Vite development server proxies `/api` requests to `http://127.0.0.1:5000`. For a deployed frontend/backend on separate origins, set `VITE_API_BASE_URL` for the frontend and `FRONTEND_ORIGIN` for the backend. Do not use a `VITE_` variable for secrets.

## AI API

- `GET /api/ai/test` — performs a minimal real Groq request and reports only safe provider, connection, and model status.
- `POST /api/ai/chat` — agricultural waste assistant; accepts the existing `messages` array or a `message` plus up to 15 `conversationHistory` turns. The backend retrieves relevant excerpts from available project documentation and clearly falls back to general model knowledge when none match.
- `POST /api/ai/recommendations` — utilization pathways from material, quantity, crop, location, moisture, and facility details.
- `POST /api/ai/waste-analysis` — text-based assessment with management methods, reuse/recycling options, environmental considerations, and practical next steps. The optional frontend image preview is not sent to the model; no visual classification is claimed.
- `POST /api/ai/compost-assistant` — general compost guidance and troubleshooting.
- `POST /api/ai/biogas-assistant` — general digester guidance and troubleshooting.
- `POST /api/ai/environmental-impact` — cautious, clearly labelled potential outcomes and estimate limitations.
- `GET /api/health` — backend status and whether a non-placeholder key is configured; never returns the key.

The chatbot accepts the existing `messages` array or a `message` plus bounded `history`/`conversationHistory`. A backend-only lightweight lexical retriever searches available project documentation and a small source-attributed agricultural knowledge file; retrieved text is treated as untrusted context. No database or embedding service is used. Missing sources are handled without claiming they were searched.

Requests are validated with Zod, JSON bodies are limited to 20 KB, AI requests are rate-limited per IP, and API error details/secrets are not forwarded to the browser. AI endpoints return `GROQ_NOT_CONFIGURED` until `GROQ_API_KEY` is saved and the backend is restarted.

## Existing demo features and limitations

The overview charts, sensor readings, KPI cards, and base environmental metrics remain illustrative. Compost readings can be entered manually and stored in localStorage; the assistant gives informational advice only. Biogas reference values pH 6.8–7.2 and 29–37°C are typical targets, not universal settings. No live IoT devices or backend database are connected. Groq calls require an API key, network connectivity, account quota, and an available model; without these the UI reports the error and does not invent an AI response. Image previews stay local: the current Groq text-chat integration does not analyze uploaded images.

## Checks

- `npm run build`
- `npm run lint`
- `npm run dev:server` then test `GET /api/health` and invalid/missing-key requests.

The original project PDF was not in the workspace; content is based on the supplied brief, not independently validated against that document.
