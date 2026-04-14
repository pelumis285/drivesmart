# DriveSmart Starter

This is a React Native TypeScript starter scaffold for the **DriveSmart** app described in your pasted plan.

## What is included
- App structure for Home, Orders, and Settings screens
- Order ranking and recommendation logic
- Active trip tracking so the app can compare new offers against the route you already accepted
- Route-aware scoring that boosts same-direction offers and penalizes opposite-direction offers
- Starter market-zone catalog and route-fit reasons like "starts near your current dropoff"
- Geometry-based route overlap checks so "close route" means actual path fit, not just matching text
- Current-zone scoring so offers are also ranked by how far the pickup is from where the driver is likely waiting
- Android live GPS polling with manual-zone fallback for pickup scoring
- Android foreground-service shift tracking so location can keep updating after the app is backgrounded
- Proxy-first Google Routes integration hooks for live pickup/trip distance and ETA scoring
- Driver sign-in with backend-issued access tokens instead of one shared proxy secret
- Fake seed data for testing
- Android notification listener starter files
- Setup instructions

## Quick start
1. Create a new React Native TypeScript app:
   ```bash
   npx react-native@latest init DriveSmart --template react-native-template-typescript
   ```
2. Copy the contents of this starter into your new project.
3. Install packages:
   ```bash
   npm install @react-navigation/native @react-navigation/bottom-tabs
   npm install react-native-safe-area-context react-native-screens react-native-vector-icons
   ```
4. Run:
   ```bash
   npm start
   npm run android
   ```

## Local route proxy
1. Copy `server/.env.example` to `server/.env`.
2. Generate a password hash:
   ```bash
   npm run hash-password -- "your-driver-password"
   ```
3. Rotate any Google key that has already been pasted into chat or shared elsewhere, then put the new key only in `server/.env`.
4. Set `GOOGLE_MAPS_API_KEY`, `DRIVESMART_AUTH_TOKEN_SECRET`, `DRIVESMART_DRIVER_EMAIL`, and paste the generated hash into `DRIVESMART_DRIVER_PASSWORD_HASH`.
   Your `server/.env` should look like:
   ```dotenv
   GOOGLE_MAPS_API_KEY=your-rotated-google-routes-key
   DRIVESMART_AUTH_TOKEN_SECRET=change-me-long-random-secret
   DRIVESMART_AUTH_TOKEN_TTL_SEC=28800
   DRIVESMART_DRIVER_ID=driver-demo
   DRIVESMART_DRIVER_NAME=DriveSmart Driver
   DRIVESMART_DRIVER_EMAIL=driver@example.com
   DRIVESMART_DRIVER_PASSWORD_HASH=paste-output-from-npm-run-hash-password
   ROUTES_PROXY_HOST=0.0.0.0
   ROUTES_PROXY_PORT=8787
   ROUTES_PROXY_TIMEOUT_MS=10000
   ROUTES_PROXY_CACHE_TTL_MS=45000
   ROUTES_PROXY_ALLOW_ORIGIN=*
   ```
5. Start the backend:
   ```bash
   npm run proxy
   ```
6. Check the health endpoint:
   ```bash
   curl http://127.0.0.1:8787/health
   ```
   `routesReady: false` is okay until you add a Google Maps key. Login can still be tested first.
7. Sign into the app with the same email and password you configured in `server/.env`.
8. For the Android emulator, keep `proxyUrl` at `http://10.0.2.2:8787/routes/estimate`.
9. For a physical phone, replace `10.0.2.2` with your computer's LAN IP in `src/config/routes.ts`.

## Notes
- Android notification reading requires granting **Notification Access** on the device.
- Android live pickup scoring also requires **Location** permission on the device.
- True background shift tracking also needs **Background Location** permission on Android 10+ and runs as a foreground service with an ongoing notification.
- This app is designed as an assistant only. It does **not** auto-accept or control driver apps.
- In this starter, route matching uses notification text plus a local zone catalog in `src/utils/zoneCatalog.ts` and geometry helpers in `src/utils/geo.ts` to infer nearby neighborhoods, likely direction, and path overlap.
- In this starter, live GPS is Android-only and falls back to the selected manual zone when location is unavailable.
- `src/config/routes.ts` now defaults to local proxy mode for development.
- The mobile app now signs into the backend at `/auth/login` and sends a backend-issued bearer token to `/routes/estimate`.
- Recommended production setup: keep `mode: 'proxy'`, but replace the bootstrap `.env` user with a real user database and refresh-token flow.
- Direct mobile Google Routes calls are wired as a dev-only fallback and require a dedicated API key plus Android package/certificate restrictions.
- The local Node proxy lives at `server/routes-proxy.mjs` and keeps the Google web-service key on the server side.
- Password hashing and token signing helpers live in `server/auth.mjs`, and `server/hash-password.mjs` can generate starter password hashes.
- The proxy request body expected by the app is:
  ```json
  {
    "origin": { "lat": 43.6532, "lng": -79.3832, "label": "Downtown dropoff" },
    "pickup": { "lat": 43.659, "lng": -79.347, "label": "Riverside" },
    "destination": { "lat": 43.671, "lng": -79.386, "label": "Yorkville" },
    "options": {
      "travelMode": "DRIVE",
      "routingPreference": "TRAFFIC_AWARE",
      "avoidTolls": false,
      "avoidHighways": false,
      "avoidFerries": false
    }
  }
  ```
- The proxy response should normalize the Google result into:
  ```json
  {
    "provider": "google-routes",
    "cached": false,
    "driver": { "id": "driver-demo", "email": "driver@example.com" },
    "pickupLeg": { "distanceMeters": 2100, "durationSeconds": 420 },
    "tripLeg": { "distanceMeters": 5800, "durationSeconds": 900 },
    "totalDistanceMeters": 7900,
    "totalDurationSeconds": 1320
  }
  ```
- Login request:
  ```json
  {
    "email": "driver@example.com",
    "password": "your-driver-password"
  }
  ```
- Login response:
  ```json
  {
    "driver": {
      "id": "driver-demo",
      "email": "driver@example.com",
      "name": "DriveSmart Driver"
    },
    "accessToken": "base64url.payload.signature",
    "expiresAt": "2026-04-12T18:00:00.000Z"
  }
  ```
- When a driver accepts an order, they should mark it as the **active route** inside the app so incoming offers can be checked for route conflicts.
