# KRUSHI

KRUSHI is a farmer-focused, full-stack application built with React, Vite, a Node.js HTTP API, and SQLite. It includes account-based farm records, an optional Gemini Vision crop-screening integration, an optional Agmarknet market-price integration, weather forecasts, and stage-wise investment tracking. Several other roadmap modules still use clearly labeled demo calculations.

## Requirements

- Node.js 20.19 or newer
- npm

## Local setup

```sh
npm install
Copy-Item .env.example .env
npm run dev:full
```

Open the Vite URL shown in the terminal (normally `http://localhost:5173`). Vite proxies `/api` requests to the local Node server on port 3001. Alternatively, start the frontend with `npm run dev` and API with `npm run dev:api` in separate terminals.

Create an account in the app. Passwords must be at least 12 characters. Sessions use an HttpOnly, SameSite=Lax cookie; production cookies are Secure. Existing anonymous demo records are retained on disk but are not assigned to or shown to any new account.

## Optional live providers

Set these server-side values in `.env`; never add real keys to frontend variables or commit them:

- `GEMINI_API_KEY` — enables crop-image screening through Google Gemini Vision. `GEMINI_MODEL` defaults to `gemini-2.5-flash`. Images are sent to Google for inference, are not stored by KRUSHI, and must not be treated as a confirmed diagnosis.
- `DATA_GOV_IN_API_KEY` — enables the Agmarknet mandi-price adapter using the data.gov.in resource ID configured in `server/providers/dataGov.js`. The adapter currently assumes the documented resource identifier and common response fields; verify key/resource access and returned records with your data.gov.in account before relying on market figures. It does not substitute sample values when the provider is unavailable.

Without a configured key, the corresponding feature returns a clear unavailable response. Fertilizer budget examples and several other modules remain illustrative rather than live quotes, endorsements, or verified agricultural recommendations.

## Production build

```sh
npm run build
npm start
```

The Node server serves the built frontend and API on `http://127.0.0.1:3001`. Set `PORT` to change the port and `HOST` to choose the bind address. The SQLite database is created at `data/krushi.sqlite`; set `KRUSHI_DB_PATH` to choose another file. Database files and secrets are excluded from Git. For deployment, serve the frontend and API from the same HTTPS origin, use a persistent protected volume and encrypted backups, and keep `HOST` private behind a correctly configured HTTPS reverse proxy. The included SQLite store is intended for a single application instance, not a horizontally scaled deployment.

## The 14 module workflows

1. **Crop selection advisor:** ranks crops using season, soil, pH, water, and budget with demo rules; saves inputs and recommendations.
2. **Crop scan:** sends a camera image to Gemini for cautious visual health screening; results are not a confirmed disease diagnosis.
3. **Disease and pest:** classifies symptom text into possible pest, fungal-like, stress, or unclear categories using demo rules.
4. **Weather:** uses browser location and the Open-Meteo forecast API, with clearly labeled sample fallback values.
5. **Smart phone notifications:** schedules a browser reminder and saves its details. The tab must remain open; this is not background push or SMS.
6. **Fertilizer:** scans an image for cautious soil-test-first nutrient guidance, shows an explicitly illustrative budget estimate, and opens a Google Maps shop search. Shop availability and prices are not verified.
7. **Trusted medicine advisor:** offers a crop-specific product-label and safe-use checklist; it does not prescribe pesticide doses.
8. **Soil analysis:** interprets entered NPK and pH using illustrative demo bands, not a lab test.
9. **Daily crop health:** records stage, condition, and notes, with recent saved records.
10. **Mandi prices:** queries the optional data.gov.in Agmarknet integration; no sample values are represented as live prices.
11. **Seed prices:** compares illustrative supplier estimates based on selected seed and quantity.
12. **Nearby market comparison:** ranks sample prices after estimated transport cost and a radius filter.
13. **Farm investment:** calculates costs across ten stages, saves plans in SQLite, and supports editing and reloading.
14. **Profit prediction:** calculates revenue, net profit, break-even yield, and ROI from entered values; it is a scenario, not a guarantee.

## Backend API

- `GET /api/health` — API/database health and optional provider configuration status.
- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` — account and session operations.
- `POST /api/recommendations/crops` — rule-based crop suggestions.
- `POST /api/crop-analysis` — authenticated Gemini image screening; request images are not persisted.
- `GET /api/markets?crop=...&state=...&market=...` — authenticated official mandi lookup.
- `GET /api/weather?latitude=...&longitude=...` — authenticated server-side Open-Meteo forecast proxy.
- `POST /api/investment-plans`, `GET /api/investment-plans`, `PATCH /api/investment-plans/:id` — create, list, and edit account-owned stage-wise estimates.
- `GET /api/records?type=...`, `POST /api/records` — list and persist account-owned farm records.

All `/api` endpoints other than health and account bootstrap routes require a valid session. Farm records and investment plans are scoped to their account. Authentication attempts and expensive provider lookups have basic in-memory rate limits; these limits reset when the server restarts and are not a substitute for an edge/API gateway.

## Important limitations

The app is not a substitute for local agricultural expertise. Gemini output can be wrong and should be treated as a screening aid; do not make pesticide or fertilizer decisions from image output alone. The mandi adapter needs a valid key and confirmed dataset access. Account recovery, email verification, MFA, durable distributed sessions, multi-instance database support, and production operational monitoring are not included. Do not expose a deployment publicly until HTTPS, persistent storage, backups, provider access, and operational/security requirements have been reviewed.

Camera and location need browser permission; camera access requires HTTPS or localhost.

## Scripts

- `npm run dev:full` — start frontend and API together.
- `npm run dev` — start Vite frontend.
- `npm run dev:api` — start the API server.
- `npm run build` — create the production frontend in `dist`.
- `npm start` — serve the production build and API.
- `npm run lint` — run Oxlint.
- `npm test` — run API, provider, and domain tests.
