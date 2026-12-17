# KRUSHI

KRUSHI is a farmer-focused full-stack hackathon prototype built with React, Vite, a Node.js HTTP API, and SQLite.

## Requirements

- Node.js 20.19 or newer
- npm

## Development

```sh
npm install
npm run dev:full
```

Open the Vite URL shown in the terminal (normally `http://localhost:5173`). The frontend proxies `/api` requests to the local Node server on port 3001. Alternatively, start the frontend with `npm run dev` and API with `npm run dev:api` in separate terminals.

## Production build

```sh
npm run build
npm start
```

The Node server serves the built frontend and API on `http://127.0.0.1:3001`. Set `PORT` to change the port. The SQLite database is created at `data/krushi.sqlite`; set `KRUSHI_DB_PATH` to choose another file. Database files and secrets are excluded from Git.

## Backend API

- `GET /api/health` — API and database health check.
- `POST /api/recommendations/crops` — rule-based crop suggestions; records the request in SQLite.
- `GET /api/weather?latitude=...&longitude=...` — server-side Open-Meteo forecast proxy.
- `POST /api/investment-plans`, `GET /api/investment-plans`, `PATCH /api/investment-plans/:id` — create, list, and edit persistent stage-wise estimates.
- `GET /api/records?type=...`, `POST /api/records` — persist and list scan and farm-module records.

## Prototype limitations

- **Crop scan:** the browser uses a simple pixel-color heuristic. It is not a trained AI model and cannot diagnose plant disease. Images are analyzed in the browser; scan summaries, not image files, are stored.
- **Crop advice:** recommendations are deterministic prototype rules, not an AI model or substitute for a local agronomist.
- **Fertilizer and markets:** product suggestions and prices are sample estimates. The Maps link searches for nearby shops; KRUSHI does not yet verify shop listings, inventory, or prices.
- **Other modules:** some screens still return demo content.
- **Security and deployment:** this prototype has no user authentication or multi-farmer access controls. The API binds to localhost by default. Do not expose it publicly or use it for sensitive farm records until authentication, authorization, backups, and deployment configuration are added.

Camera and location need browser permission; camera access requires HTTPS or localhost.

## Scripts

- `npm run dev:full` — start frontend and API together.
- `npm run dev` — start Vite frontend.
- `npm run dev:api` — start the API server.
- `npm run build` — create the production frontend in `dist`.
- `npm start` — serve the production build and API.
- `npm run lint` — run Oxlint.
- `npm test` — run API and domain tests.
- `npm test` — run API and domain tests.
