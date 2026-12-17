# KRUSHI

KRUSHI is a farmer-focused React prototype for crop selection, crop health scanning, local weather, fertilizer guidance, and farm investment planning.

## Run locally

```sh
npm install
npm run dev
```

Create a production build with `npm run build`.

## Current prototype features

- **Crop advisor:** ranks sample crop recommendations from the farm details entered.
- **Crop scan:** captures an image from the device camera and uses a simple in-browser color heuristic to flag possible leaf damage. This is a demo, not a trained disease-detection model or a confirmed diagnosis.
- **Weather:** requests browser location and fetches forecasts from Open-Meteo. If location or network access is unavailable, the interface uses sample fallback values.
- **Fertilizer:** scans a camera image and provides sample fertilizer suggestions, estimated prices, and a Google Maps search for nearby shops. Prices and shop names are examples, not verified live inventory or endorsements.
- **Investment:** estimates stage-wise costs from land preparation through post-harvest and lets farmers edit each amount.
- **Other modules:** interactive prototype flows with sample outputs.

Camera and location require the relevant browser permissions. Camera access generally requires HTTPS or localhost.

## Scripts

- `npm run dev` — start Vite development server.
- `npm run build` — create a production build in `dist`.
- `npm run preview` — preview the production build.
- `npm run lint` — run Oxlint.
