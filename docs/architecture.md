# PeakFit system architecture

## Runtime and repository boundaries

```text
PeakFit/
  apps/
    api/                    Express API and Mongoose persistence
      src/app.js            HTTP configuration and API endpoints
      src/server.js         Runtime configuration and database lifecycle
      src/models/index.js   Domain schemas and indexes
      test/                 API and database integration tests
    web/                    React, Vite and Tailwind CSS
      src/api.js            Browser API transport
      src/main.jsx          Routing and starter screens
    mobile/                 Flutter, Riverpod, Dio and GoRouter
      android/              Android Gradle host and manifests
      lib/main.dart         Routing and connection screen
      bootstrap.ps1         Restores packages and configures the Android host
      config/               Debug-only emulator network policy
      test/                 Flutter widget tests
  docs/                     Architecture and OpenAPI
  .github/workflows/        CI checks
```

React renders web screens and uses TanStack Query for server state. Flutter uses Material 3, Riverpod for application state, Dio for REST calls, and GoRouter for navigation. Both clients call the same Express API and use the same data contract. Express applies security headers, browser origin configuration and structured errors. Mongoose owns database access. The API has separate liveness and database readiness checks.

In production, an HTTPS reverse proxy can serve the Vite build and forward /api to the Node process on the same origin. For separate web and API origins, configure WEB_ORIGIN for the deployed frontend and use VITE_API_ORIGIN at web build time. The Android app uses the public HTTPS API URL. Set HOST=0.0.0.0 only when the deployment binding requires it. Keep MongoDB access and AI provider credentials in backend configuration.

## Data and service design

- Identity and preferences use Users, FitnessGoals and a separate refresh-session collection. The public API authenticates each request and scopes all personal queries to the authenticated user.
- FoodItems and Recipes are shared catalogs. FoodLogs store a snapshot of serving weight, estimate status, nutrients and provenance so catalog updates preserve past totals.
- Activities, SleepRecords, Workouts, WaterLogs, WeightRecords and RecoveryLogs hold user-owned events. Use compound indexes beginning with user ID for history and unique idempotency indexes for imported records. Health Connect imports use source and device record identity. Aggregate overlapping sources according to metric, interval and source priority.
- Store instants in UTC. Day summaries and manual date entries use Asia/Kolkata boundaries. Use grams, centimetres, kilograms, millilitres, kcal and INR internally, with household portion conversion at the API boundary.
- Derive NutritionLogs or equivalent daily summaries from food and water entries. Keep summary updates reconstructible from source entries. Represent missing nutrients separately from known zeroes.
- AIConversations hold user-owned conversation history. A backend AI adapter receives the minimum permissioned profile and log summaries. The provider has no access to MongoDB or direct authority to change tracker records.
- Account deletion revokes sessions and removes user-owned records. Operational monitoring should redact request bodies, tokens, AI messages and database credentials. Schedule Atlas backups and exercise restores before launch.

## Phase gates

| Phase | Delivery and verification |
| --- | --- |
| 1 | Repository, runnable starter clients, API health/readiness and CI. Verify web build, HTTP contract and Android widget/emulator flow. |
| 2 | Atlas connection and domain schemas. Verify validation, compound indexes and database round trips. |
| 3 | JWT access tokens, rotated refresh sessions, password reset, onboarding and editable initial targets. Verify session replay and ownership boundaries. |
| 4 | React routes, protected layouts, forms, states and themes. Verify normal navigation and API calls. |
| 5 | Android screens, secure storage, charts and shared account state. Verify emulator and physical device flows. |
| 6 | Food, nutrition, water, activity, sleep, workout, recovery and body trackers. Verify IST boundaries, correct aggregates and idempotent import. |
| 7 | Source-attributed Indian food data and recipes. Verify serving math, filters and diet restrictions. |
| 8 | Permission-aware assistant and recipe suggestions. Verify behavior with missing logs, provider outage and revoked consent. |
| 9 | End-to-end, security, privacy, rate limits and monitoring. Verify cross-client sync and deletion. |
| 10 | Hosted HTTPS apps, Atlas backups, signed Android builds and deployment automation. Verify release builds and restore procedures. |

## Implemented HTTP endpoints

`GET /api/health` returns HTTP 200 and `{"status":"ok","service":"peakfit-api"}`.

`GET /api/ready` returns HTTP 200 and `{"status":"ready","database":"connected"}` when Mongoose is connected. Without a configured database it returns HTTP 503 and `{"status":"unavailable","database":"not_configured"}`.

Unknown routes return HTTP 404 and `{"error":{"code":"NOT_FOUND","message":"Route not found."}}`.


## HTTP module boundaries

The current API issues signed JWTs in HttpOnly cookies. It verifies the signature, issuer, audience and expiry, then checks the stored session digest before reading or modifying an owner's records. The same session protects the journal, wellness and private progress-photo routes. The longer-term design below includes refresh-token rotation.

| Owner | Route families | Responsibilities |
| --- | --- | --- |
| Authentication | /api/auth | Registration, login, refresh, logout and password recovery. Short-lived JWT access tokens. Store only digests of opaque refresh and reset tokens. Rotate refresh tokens atomically and revoke the session family on replay. |
| Identity | /api/users, /api/goals | View and update a private profile, manage consent, calculate initial targets, apply target overrides and delete an account. |
| Food and nutrition | /api/foods, /api/food-logs, /api/nutrition | Search the Indian catalog, convert household servings, maintain snapshots and calculate daily and weekly nutrient totals. |
| Fitness and lifestyle | /api/activities, /api/sleep, /api/workouts, /api/water, /api/weight, /api/recovery | Manual or permissioned device entry, user-scoped histories, daily summaries, reminders and recovery views. |
| Recipe catalog | /api/recipes | Filter on diet, meal, nutrition, preparation time and estimated INR cost. Personalize rankings from preferences and remaining targets. |
| Assistant | /api/ai | Send requests to the configured provider from the backend only, enforce consent, show missing data and return safe general suggestions. |
| Progress | /api/progress | Aggregate week and month summaries from shared tracker data for the web and mobile charts. |

Web refresh sessions use HttpOnly secure production cookies with origin and CSRF controls on cookie-authenticated mutations. Android stores the refresh credential in secure storage. Rate limits vary by operation and use a deployment-wide store when the API runs multiple instances. Public responses omit credential material, stack traces and other users' record identifiers.

History endpoints use bounded date windows and stable cursor pagination. The server validates new records against the owning account and derives the account ID from authentication. Tracker and AI retention, Atlas backups, restore drills and account deletion are deployment requirements. Android asks for Health Connect permissions only when the user enables sync. Manual logging remains available when permissions or compatible devices are absent.

## Platform delivery phases

The React frontend lives in `apps/web`, the Express backend in `apps/api`, and the existing Android client in `apps/mobile`. Start both Node workspaces from the repository root with `npm.cmd ci` and `npm.cmd run dev`. Set the Atlas URI in `apps/api/.env`. The browser calls `/api` through Vite, and Flutter calls the same routes directly.

| Phase | Working deliverable or planned acceptance check |
| --- | --- |
| 1. Architecture | React mounts in `apps/web/src/main.jsx`. Routes live in `apps/web/src/App.jsx`, journal screens in `apps/web/src/pages/Dashboard.jsx`, and HTTP calls in `apps/web/src/services/api.js`. Express starts in `apps/api/src/server.js` and mounts routes in `apps/api/src/app.js`. |
| 2. Frontend | Add navigable dashboard sections, responsive sidebar, dark theme and accessible interactive charts. |
| 3. Backend | Extend the existing REST endpoints by domain and document each contract in `docs/openapi.yaml`. |
| 4. Database | Extend the schemas in `apps/api/src/models/index.js` and verify owner-scoped queries and indexes. |
| 5. Identity | Add JWT sessions, bcrypt migration for existing accounts, password recovery and profile editing. |
| 6. Assessment | Collect goals, measurements, preferences and allergies. Explain estimates and handle missing inputs. |
| 7. Tracking | Combine journal, sleep, steps and targets into the daily dashboard. |
| 8. Coach | Add server-side AI calls with explicit consent and bounded, safety-checked advice. |
| 9. Recipes | Filter Indian meals by dietary preferences and allergies, then personalize by ingredients and goal. |
| 10. Plans | Track portions, favourite meals, workout sets and calendar completions. |
| 11. Progress | Generate weekly summaries, goal trends and an owner-only photo timeline. |
| 12. Release | Verify privacy, account recovery, accessibility, mobile compatibility and deployment configuration. |
