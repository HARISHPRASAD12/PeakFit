# Phase 2 database

Thirteen Mongoose models live in `apps/api/src/models/index.js` and are registered by `apps/api/src/server.js`. The API connects to MongoDB using `MONGODB_URI`. Mongoose uses named references, validates model writes, and attaches creation and update timestamps.

| Collection model | Access boundary and indexes |
| --- | --- |
| User | Unique lowercased email. Regular queries omit the password hash. |
| FitnessGoal | One active target set per user. |
| FoodItem | Shared catalog, unique slug and text search across name and aliases. |
| FoodLog | Owner and timestamp. Includes serving, nutrient and provenance snapshots. |
| NutritionLog | One calculated summary per owner and IST date. |
| Activity, SleepRecord | Owner and start time, with a unique owner, source, origin and external ID combination for device imports. |
| Workout, WaterLog, WeightRecord | Owner and timestamp. |
| Recipe | Unique slug and combined diet, category and preparation time index. |
| RecoveryLog | One owner record per IST date. |
| AIConversation | Owner and last message time. |

The client and API share `/api/health` and `/api/ready` during this phase. With MongoDB connected, a request such as `Invoke-RestMethod http://127.0.0.1:3001/api/ready` returns `{"status":"ready","database":"connected"}`. The journal now authenticates each domain request using the session digest and expiry on the user record. MongoDB references help describe ownership. The API must apply the authenticated owner to every private query and never trust a client-supplied owner ID.

To run database tests on Windows, provide a disposable MongoDB instance or a test Atlas user allowed to create and drop test databases. The model suite generates its own unique database name and removes that database after the test.

```powershell
npm.cmd ci
$env:PEAKFIT_TEST_MONGODB_URI = 'mongodb://127.0.0.1:27017/peakfit_test'
npm.cmd test
Remove-Item Env:PEAKFIT_TEST_MONGODB_URI
```

The round-trip suite writes clearly marked fixtures to a temporary database and verifies indexes, private query filters, date and interval validation, and persistence. The GitHub Actions configuration runs these tests against MongoDB 7 in CI.

Production starts with automatic collection and index creation disabled. Once `MONGODB_URI` points to the intended database, run `npm.cmd run db:indexes -w @peakfit/api` before starting the API. This creates indexes, installs BSON collection validators and retains additional independently configured validation clauses. MongoDB checks incoming inserts and updates, including writes made outside Mongoose. Existing documents are checked on their next write. Use a database preparation account with `collMod`, collection creation and index creation permissions.

ProgressPhoto stores a sanitized JPEG per owner and slot, with a unique index on both fields. RateBucket stores expiring, keyed counters for authentication attempts and photo uploads. All API instances share these counters. Each process also applies a general IP limit of 240 requests per minute.
Load and validate full documents when editing records with cross-field constraints, including source identifiers, sleep duration and session boundaries.
