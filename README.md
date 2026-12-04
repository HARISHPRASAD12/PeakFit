# PeakFit

PeakFit is an Indian fitness and nutrition platform designed around a shared API for web and Android. The web journal supports accounts, daily meal, workout, water and weight entries, and history by IST date. Android supports accounts, water, workout and weight entry, and viewing the current daily journal.

## Start the complete local journal

Run `npm.cmd run dev` from the project root after installing dependencies with `npm.cmd ci`. Open http://localhost:5173 and choose **Create an account**. The launcher uses the configured MongoDB URI or, on this Windows workspace, the bundled MongoDB executable and a persistent database in `.tooling/peakfit-data`. Stop the launcher with Ctrl+C. On other machines, configure `MONGODB_URI` in `apps/api/.env` first.

One active session per account is supported. Signing in on another device ends the previous session. Android keeps its session in memory until the journal screen closes.

## Run the web and API separately

From the repository root in PowerShell, with Node.js 22.12+ and npm installed:

```powershell
npm.cmd ci
if (-not (Test-Path apps/api/.env)) { Copy-Item apps/api/.env.example apps/api/.env }
if (-not (Test-Path apps/web/.env)) { Copy-Item apps/web/.env.example apps/web/.env }
npm.cmd run dev:api
```

In another terminal at the repository root:

```powershell
npm.cmd run dev:web
```

Open [PeakFit](http://localhost:5173) and use **API status** to check the connection. The Vite proxy forwards development requests to port 3001. If you change the API port, update the proxy in `apps/web/vite.config.js` or set `VITE_API_ORIGIN`.

Set `MONGODB_URI` in `apps/api/.env` to a local MongoDB or Atlas connection string to enable database readiness. On Atlas, provision a database user and allow connections from the API host. In the default local setup the liveness endpoint works, and readiness returns HTTP 503 with `database: not_configured`. The repository contains no tracker records to seed.

## Security setup

For deployment, set `NODE_ENV=production`, `MONGODB_URI`, `WEB_ORIGIN` (the exact HTTPS website origin), and `JWT_SECRET` in the API host's secret settings. Generate a separate signing key for each environment with the following command and save its output privately. All API instances in one deployment must use the same key.

```powershell
node -p "require('node:crypto').randomBytes(32).toString('hex')"
```

Keep provider credentials in the API environment. The web build accepts only the public `VITE_API_ORIGIN` setting. Serve the web app and API on the same site for the Strict session cookie, for example by proxying `/api` on the web origin. If the API runs behind a reverse proxy, set `TRUSTED_PROXY_IPS` to the literal addresses of the proxies that overwrite the forwarded client address.

Prepare an existing MongoDB database with an account permitted to create indexes and install collection validators. Run this once per deployment or after schema changes.

```powershell
npm.cmd run db:indexes -w @peakfit/api
```

The first sign-in after this upgrade preserves the account and upgrades its password hash. A session lasts up to seven days. Signing in elsewhere, signing out, resetting the password, or rotating the signing key invalidates the old session. Local development uses a temporary signing key when `JWT_SECRET` is empty.

Open **Fitness progress** to add, replace or remove private before and after photos. Each slot accepts a JPEG or PNG up to 4 MiB and 12 megapixels. PeakFit stores a resized JPEG with the original metadata removed. The photo endpoints require the owner's session.

## Run Android

Install Flutter with Dart 3.6 or later, an Android SDK and an emulator. Make sure the Android toolchain passes `flutter doctor -v`. With the API running on port 3001, execute from the repository root:

```powershell
powershell -ExecutionPolicy Bypass -File apps/mobile/bootstrap.ps1
Set-Location apps/mobile
flutter analyze
flutter test
flutter run
```

The Android host lives in apps/mobile/android. The bootstrap restores packages and applies a debug-only policy for local HTTP to the emulator host alias. Use JDK 17 or 21 for the Gradle build. For a physical device, deploy the API behind HTTPS or use an HTTPS development endpoint and run `flutter run --dart-define=PEAKFIT_API_ORIGIN=https://your-api-host`.

## Verify

```powershell
npm.cmd test
npm.cmd run build
Invoke-RestMethod http://127.0.0.1:3001/api/health
```

For setup details, service boundaries and phase acceptance checks, see [Architecture](docs/architecture.md). The [OpenAPI contract](docs/openapi.yaml) describes the implemented endpoints. The [database guide](docs/database.md) describes Phase 2 schemas and database tests.


To run the readiness and persistence checks, set the test URI before running the suite. The persistence tests use an isolated temporary database and remove it afterward.

```powershell
$env:PEAKFIT_TEST_MONGODB_URI = 'mongodb://127.0.0.1:27017/peakfit_test'
npm.cmd test
Remove-Item Env:PEAKFIT_TEST_MONGODB_URI
```



With the API running, exercise the same HTTP transport the Android app uses from the host Flutter test runner:

```powershell
Set-Location apps/mobile
flutter test --dart-define=PEAKFIT_LIVE_API_ORIGIN=http://127.0.0.1:3001
```

## Phase 2 web interface

Use Node.js 22.12 or newer. From the repository root, run `npm.cmd ci` to install the locked dependencies and `npm.cmd run dev` to start the API and web app. The local URL is http://127.0.0.1:5173. The web app uses Axios and the Vite proxy to reach the API. MongoDB configuration belongs in `apps/api/.env`.

| File | Responsibility |
| --- | --- |
| apps/web/src/App.jsx | Site routes, API status and the theme preference for this browser |
| apps/web/src/pages/AccountForm.jsx | Sign-in and account creation |
| apps/web/src/pages/Dashboard.jsx | Authenticated navigation, date selection, overview, journal and progress pages |
| apps/web/src/components/EntryForm.jsx | Save a water, meal, weight or workout entry through the API |
| apps/web/src/components/WeeklyChart.jsx | Recharts visualization and accessible daily values table |
| apps/web/src/journal.js | Journal units, IST date helpers and totals |
| apps/web/src/services/api.js | API transport and account-scoped query keys |
| apps/web/src/style.css | Desktop sidebar, mobile navigation, colours and reduced-motion behaviour |

Sign in and open **Overview** (`/dashboard`). Select a metric card to explore its seven-day trend, or open **View daily values** for the numbers behind the chart. **Weekly consistency** counts the days with a journal entry. Select a weekday to inspect that date. **Log an entry** opens today's journal. Missing measurements appear as gaps, and body weight shows the latest measurement on the selected day. Dates use India Standard Time. The theme button saves your light or dark preference on this browser.

Run `npm.cmd run build` to produce the deployable frontend in `apps/web/dist`.

## Platform pages

| Page | Browser path | Implementation under apps/web/src |
| --- | --- | --- |
| Landing | / | pages/PublicPages.jsx |
| Sign up | /signup | pages/AccountForm.jsx |
| Login | /login | pages/AccountForm.jsx |
| Forgot password and reset link | /forgot-password | pages/PublicPages.jsx |
| Fitness assessment | /assessment | pages/ProfilePage.jsx |
| Main dashboard | /dashboard | pages/Dashboard.jsx |
| AI fitness coach | /coach | pages/AdvicePage.jsx |
| AI recipe recommendations | /recipes | pages/AdvicePage.jsx and recipes.js |
| Workout planner | /workouts | pages/SchedulePage.jsx |
| Nutrition tracker | /nutrition | pages/Dashboard.jsx and components/EntryForm.jsx |
| Water tracker | /water | pages/Dashboard.jsx and components/EntryForm.jsx |
| Sleep tracker | /sleep | pages/SchedulePage.jsx |
| Weight tracker | /weight | pages/Dashboard.jsx and components/EntryForm.jsx |
| Fitness progress | /progress | pages/Dashboard.jsx and components/WeeklyChart.jsx |
| User profile | /profile | pages/ProfilePage.jsx |
| Settings | /settings | pages/ProfilePage.jsx |

The workspace navigation is defined in `apps/web/src/navigation.js`. New users start with the fitness assessment. A planned workout can be marked complete in the schedule. To record actual minutes for a chart, log the session in the daily journal.

The private profile, sleep, workout schedule and AI endpoints live in `apps/api/src/wellness.js`. Password recovery lives in `apps/api/src/tracker.js`. The optional provider settings are listed in `apps/api/.env.example`. Use `OPENAI_API_KEY` for coach and recipe requests. Enable AI personalization in Settings before sending a question. The Indian recipe collection can be used independently. Set `RESEND_API_KEY`, a verified sender in `RESET_FROM_EMAIL` and the site's actual `WEB_ORIGIN` for password-reset email. Restart the API after updating the server environment.
