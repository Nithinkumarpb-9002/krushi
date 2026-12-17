# KRUSHI

KRUSHI is a farmer-focused, full-stack hackathon demo built with React, Vite, a Node.js HTTP API, and SQLite. All 14 roadmap modules have an individual workflow; outputs marked demo/sample are illustrative, not professional or verified agricultural advice.

## Requirements

- Node.js 20.19 or newer
- npm

## Development

```sh
npm install
npm run dev:full
```

Open the Vite URL shown in the terminal (normally `http://localhost:5173`). Vite proxies `/api` requests to the local Node server on port 3001. Alternatively, start the frontend with `npm run dev` and API with `npm run dev:api` in separate terminals.

## Production build

```sh
npm run build
npm start
```

The Node server serves the built frontend and API on `http://127.0.0.1:3001`. Set `PORT` to change the port. The SQLite database is created at `data/krushi.sqlite`; set `KRUSHI_DB_PATH` to choose another file. Database files and secrets are excluded from Git.

## The 14 module workflows

1. **Crop selection advisor:** ranks crops using season, soil, pH, water, and budget with demo rules; saves the recommendation and submitted farm inputs.
2. **Crop scan:** captures a camera image and uses an in-browser pixel-color heuristic for possible leaf stress. It is not a trained disease model or confirmed diagnosis; only the scan summary is saved.
3. **Disease and pest:** classifies symptom text into possible pest, fungal-like, stress, or unclear categories and gives cautious next steps.
4. **Weather:** uses browser location and the Open-Meteo forecast API, with clearly labeled sample fallback values.
5. **Smart phone notifications:** schedules a browser reminder and saves its details. The tab must remain open; this is not background push or SMS.
6. **Fertilizer:** scans an image, shows sample product/cost guidance, and opens a Google Maps shop search. Shop availability and prices are not verified.
7. **Trusted medicine advisor:** offers a crop-specific product-label and safe-use checklist; it does not prescribe pesticide doses.
8. **Soil analysis:** interprets entered NPK and pH using illustrative demo bands, not a lab test.
9. **Daily crop health:** records stage, condition, and notes, with recent saved records.
10. **Mandi prices:** shows sample crop/city prices, not live mandi quotes.
11. **Seed prices:** compares illustrative supplier estimates based on selected seed and quantity.
12. **Nearby market comparison:** ranks sample prices after estimated transport cost and a radius filter.
13. **Farm investment:** calculates costs across ten stages, saves plans in SQLite, and supports editing and reloading.
14. **Profit prediction:** calculates revenue, net profit, break-even yield, and ROI from entered values; it is a scenario, not a guarantee.

## Backend API

- `GET /api/health` — API and database health check.
- `POST /api/recommendations/crops` — rule-based crop suggestions; records the request in SQLite.
- `GET /api/weather?latitude=...&longitude=...` — server-side Open-Meteo forecast proxy.
- `POST /api/investment-plans`, `GET /api/investment-plans`, `PATCH /api/investment-plans/:id` — create, list, and edit persistent stage-wise estimates.
- `GET /api/records?type=...`, `POST /api/records` — persist and list scan and farm-module records.

## Important limitations

KRUSHI currently has no trained crop AI, verified mandi/seed/fertilizer data provider, user accounts, or multi-farmer access controls. The database is local to the API host and the server binds to localhost by default. Do not expose it publicly or use it for sensitive farm records until authentication, authorization, backups, and deployment configuration are added.

Camera and location need browser permission; camera access requires HTTPS or localhost.

## Scripts

- `npm run dev:full` — start frontend and API together.
- `npm run dev` — start Vite frontend.
- `npm run dev:api` — start the API server.
- `npm run build` — create the production frontend in `dist`.
- `npm start` — serve the production build and API.
- `npm run lint` — run Oxlint.
- `npm test` — run API and domain tests.
