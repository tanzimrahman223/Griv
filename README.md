# Griv

Griv is a minimalist gym accountability platform. It will verify that members arrive at their selected gym, remain for their required workout duration, and stay accountable to their schedule.

This repository contains the production-oriented Griv application, PostgreSQL schema, verified workout flow, accountability email delivery, and deployment configuration.

## Current features

- Local email/password registration, login, logout, bcrypt hashing, Passport sessions, CSRF protection, and persistent rate limiting
- One selected gym with Google Places search or clearly labeled development/manual entry
- Monday-through-Sunday workout scheduling with per-day minimum durations
- Server-verified gym check-in using browser coordinates, accuracy, and Haversine distance
- Active workout sampling with server timestamps, geofence pauses, maximum sample gaps, resume, abandon, and automatic completion
- Dashboard, workout history, streaks, weekly/monthly statistics, missed-workout reconciliation, and timezone-aware dates
- One non-member accountability partner with expiring invitations and deduplicated completion/missed emails
- Profile, password, timezone, notification, gym, schedule, partner, retention, and account-deletion settings
- Location-data review, individual sample deletion, configurable retention, and coordinate cleanup
- Render deployment configuration, PostgreSQL migrations, health checks, structured production logs, graceful shutdown, and automated tests

## Requirements

- Node.js 20+
- PostgreSQL 15+

## Local PostgreSQL setup

The examples below assume PostgreSQL's command-line tools are on your `PATH` and the local administrative role is named `postgres`.

1. Install PostgreSQL 15 or newer and start the PostgreSQL service.
2. From the repository root, copy `.env.example` to `.env`.
3. Create separate development and test databases:

   ```text
   createdb -U postgres griv
   createdb -U postgres griv_test
   ```

   If `createdb` is unavailable, use `psql -U postgres` and run:

   ```sql
   CREATE DATABASE griv;
   CREATE DATABASE griv_test;
   ```

4. Set both connection strings in `.env`, adjusting the username, password, host, or port for your installation:

   ```text
   DATABASE_URL=postgres://postgres:postgres@localhost:5432/griv
   TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/griv_test
   ```

5. Install packages and apply the versioned development migrations:

   ```text
   npm install
   npm run db:migrate
   ```

6. Optionally create the synthetic presentation dataset. This command requires `NODE_ENV=development`, replaces only the demo account, and refuses production/test environments:

   ```text
   npm run demo:seed
   ```

7. Run the test suite, then start the app:

   ```text
   npm test
   npm run dev
   ```

8. Open `http://localhost:3000`. The health check is at `/health`.

`npm run db:init` remains a legacy one-time initializer for disposable databases. Prefer `npm run db:migrate`. Never run the full-schema `npm run db:rollback` command against production.

Use a random secret of at least 32 characters for `SESSION_SECRET`. Never commit `.env`.

Production database connections use TLS with certificate verification by default. Keep `DATABASE_SSL_REJECT_UNAUTHORIZED=true`; set it to `false` only when a managed PostgreSQL provider explicitly requires that compatibility mode.

## External services

Gym search uses the Google Maps JavaScript API and Places API (New). Accountability email delivery uses Brevo.

- **Google Maps:** In Google Cloud, enable **Maps JavaScript API** and **Places API (New)**. Create a separate browser key, add website restrictions for `http://localhost:3000/*` and each production origin, and add API restrictions for only those two APIs. Set that public key as `GOOGLE_MAPS_BROWSER_KEY` in `.env`. Never place a server or unrestricted key in this variable. When the key is empty in development, Griv clearly switches to manual coordinate entry; production disables gym setup instead.
- **Brevo:** Create an API key and verify either an individual sender address or a sending domain. Set `BREVO_API_KEY` and use the verified sender, such as `Griv <your-email@example.com>`, for `EMAIL_FROM`. Set `APP_URL` to the public HTTPS origin used in invitation links. When no key is configured outside production, Griv logs complete email previews to the development console and still records the attempt.

## Commands

```text
npm run dev          Start with Node's file watcher
npm start            Start the server
npm run db:migrate   Apply pending versioned migrations safely
npm run db:rollback:last  Reverse the latest recorded migration after review
npm run db:init      Legacy initializer for a new disposable database
npm run db:seed      Load development-only fixtures
npm run demo:seed    Reset and create the synthetic demo account
npm run demo:reset   Remove only the synthetic demo account
npm run db:rollback  Roll back all migrations
npm run workouts:mark-missed  Reconcile past required workout days
npm test             Run Jest and Supertest
npm run lint         Run ESLint
npm run format:check Check Prettier formatting
```

Development demo credentials and the recommended presentation sequence are documented in `DEMO.md`. They are synthetic and must never be reused for a real account. Demo seeding is never called by application startup, migrations, deployment, or production cron jobs.

## Missed-workout cron on Render

## Location privacy and retention

Griv requests browser location only after a user starts check-in and while the active workout page is open. It does not register a service worker or run background location tracking. The server stores each submitted sample's latitude, longitude, accuracy, calculated gym distance, geofence result, and timestamp. Users can inspect these records under **Settings → Location privacy** and delete individual samples after a workout is no longer active.

Each account selects a 30, 90, 180, or 365-day detailed-location retention period (90 days by default). Run cleanup daily with `npm run locations:cleanup`. On Render, create a daily Cron Job with build command `npm ci` and command `npm run locations:cleanup`. Alternatively, send an HTTPS `POST` with `Authorization: Bearer YOUR_CRON_SECRET` to `/internal/cron/location-retention`.

Cleanup deletes expired samples and clears expired workout start/end coordinates. It retains the workout date, gym reference, required duration, verified seconds, status, and timestamps so history and streak calculations continue to work.

### Personal data inventory

- Account: name, email, password hash, timezone, preferences, and timestamps.
- Training setup: gym name/address/coordinates/radius and weekly schedule/durations.
- Workouts: date, gym, durations, status, timestamps, and temporarily retained location evidence.
- Accountability: partner name/email, invitation status and secure token metadata, and delivery logs.
- Operations/security: server sessions, pseudonymous rate-limit records, request identifiers, and necessary error logs.

The `/privacy` and `/terms` pages require qualified legal review before public launch.

Set a random `CRON_SECRET` of at least 32 characters in the Render web service environment. The missed-workout process is safe to run more than once and evaluates each user in their own timezone.

For a Render Cron Job in the same repository, use:

```text
Schedule: 15 * * * *
Build command: npm ci
Start command: npm run workouts:mark-missed
```

Running hourly at minute 15 limits timezone-related delay without marking a user's current local day. The command exits nonzero if processing fails, allowing Render to report the failed run.

An external scheduler can instead make this authenticated request to the web service:

```text
POST https://YOUR-SERVICE.onrender.com/internal/cron/missed-workouts
Authorization: Bearer YOUR_CRON_SECRET
```

Never put `CRON_SECRET` in a query string or commit it to the repository. Temporary Brevo failures use bounded exponential backoff and are tried at most five times. Permanent provider errors remain logged and are not retried.

## Architecture

- `config/` environment, database, and session configuration
- `controllers/` request handlers
- `database/` versioned migrations, rollback, initialization, and development seeds
- `middleware/` centralized HTTP middleware
- `models/` parameterized, ownership-aware data access
- `public/` static CSS and JavaScript
- `routes/` route declarations only
- `services/` business logic and external integrations
- `tests/` automated tests
- `validators/` validation and sanitization chains
- `views/` EJS pages and reusable partials

Routes contain HTTP wiring only. Controllers translate requests and responses, services own business rules, repositories/models own parameterized PostgreSQL access, validators normalize untrusted input, and middleware applies authentication, CSRF, rate limits, headers, logging, and centralized errors. EJS renders server-owned view models; browser JavaScript requests location and submits samples but does not determine verified duration, geofence distance, completion eligibility, streaks, or ownership.

## Security baseline

Helmet security headers, bounded request bodies, HTTP-only same-site session cookies, PostgreSQL-backed sessions, production environment validation, a centralized error handler, and a non-detailed production error response are configured. Authentication uses Passport Local, bcrypt with a cost factor of 12, session regeneration after authentication, CSRF tokens, normalized input, generic credential errors, and rate limits on login and registration. Password reset is intentionally not implemented yet.

All application repository queries use PostgreSQL placeholders (`$1`, `$2`, and so on). The migration uses foreign keys, checks, and indexes as a second layer of protection. Schema integration tests run only when `TEST_DATABASE_URL` is set, and they reset that dedicated database's Griv tables before and after the suite. Never point `TEST_DATABASE_URL` at a database containing valuable data.

## Automated tests

Run unit and route tests with `npm test`. Run the coverage gate with `npm run test:coverage`. Global minimums are 65% for statements and lines, 60% for functions, and 50% for branches.

PostgreSQL integration tests require a separate database whose name contains `test`. Setup refuses any `TEST_DATABASE_URL` that does not meet that rule and never substitutes the production URL.

```powershell
$env:TEST_DATABASE_URL = 'postgres://postgres:postgres@localhost:5432/griv_test'
$env:DATABASE_URL = $env:TEST_DATABASE_URL
npm test
```

The test lifecycle recreates only the `public` schema in that guarded database, applies every migration, runs serially, and removes the schema afterward. Never use a database containing data you need.

GitHub Actions starts ephemeral PostgreSQL 16, runs migrations, formatting and lint checks, executes the complete suite with coverage, and uploads the coverage report. No Brevo key is configured, so CI cannot send real email.

## Production deployment checklist

### 1. Provision PostgreSQL

Choose one provider and create a dedicated production database. Keep production and test databases separate.

**Neon:** Open the project dashboard, choose **Connect**, and copy the direct PostgreSQL connection string with TLS required. Use the direct connection for Griv because deploy migrations use a session-level advisory lock. Neon pooled URLs use transaction-mode PgBouncer and are better suited to workloads that do not require session state. Store the selected string only as Render's `DATABASE_URL` secret.

**Supabase:** Open the project dashboard and choose **Connect**. Use the direct connection when Render can reach the project's endpoint, or the shared pooler's **session mode** connection on port 5432 when an IPv4-compatible endpoint is needed. Do not select transaction mode on port 6543 for this application. Enable PostgreSQL SSL enforcement in Supabase and store the connection string only as `DATABASE_URL`.

Keep `DATABASE_SSL_REJECT_UNAUTHORIZED=true`. Change it only if the selected provider explicitly documents a certificate compatibility requirement, then record that exception for review.

### 2. Create the Render web service

The included `render.yaml` is a secret-free Blueprint. Connect the repository in Render and either apply the Blueprint or configure the service manually:

| Render field       | Value                |
| ------------------ | -------------------- |
| Runtime            | Node                 |
| Build command      | `npm ci`             |
| Pre-deploy command | `npm run db:migrate` |
| Start command      | `npm start`          |
| Health-check path  | `/health`            |

The migration command records applied files in `schema_migrations` and takes a PostgreSQL advisory lock, so concurrent deploys do not apply the same migration twice. Render's pre-deploy command requires a plan that supports it. If it is unavailable, run `npm run db:migrate` from a one-off Render shell with the production environment before deploying the new application revision; do not place migrations in the web start command.

The server reads Render's `PORT`, binds on `HOST`, trusts exactly one proxy by default, and handles `SIGTERM`/`SIGINT` with a ten-second bounded shutdown. `/health` performs a small database query and returns `503` without internal details when PostgreSQL is unavailable.

### 3. Configure environment variables

Set secrets in Render's environment settings, never in source control or `render.yaml` values.

| Variable                           | Required            | Production value or purpose                                                  |
| ---------------------------------- | ------------------- | ---------------------------------------------------------------------------- |
| `NODE_ENV`                         | Yes                 | `production`                                                                 |
| `DATABASE_URL`                     | Yes                 | Secret PostgreSQL connection string from Neon or Supabase                    |
| `DATABASE_SSL_REJECT_UNAUTHORIZED` | Yes                 | `true` unless the provider explicitly requires otherwise                     |
| `SESSION_SECRET`                   | Yes                 | Unique cryptographically random secret of at least 32 characters             |
| `CRON_SECRET`                      | Yes                 | Different random secret of at least 32 characters for the HTTP cron endpoint |
| `APP_URL`                          | Yes                 | Final public HTTPS origin, without a trailing path                           |
| `TRUST_PROXY`                      | Yes                 | `1` for Render's single edge proxy                                           |
| `PORT`                             | Render              | Supplied automatically by Render                                             |
| `HOST`                             | No                  | Defaults to all network interfaces                                           |
| `GOOGLE_MAPS_BROWSER_KEY`          | For gym search      | Browser-restricted Google Maps key                                           |
| `BREVO_API_KEY`                    | For email           | Secret Brevo transactional-email API key                                     |
| `EMAIL_FROM`                       | With Brevo          | Verified sender, such as `Griv <your-email@example.com>`                     |
| `TEST_DATABASE_URL`                | Never in production | Used only by the automated test suite                                        |

With `NODE_ENV=production`, startup refuses missing core variables, short secrets, a non-HTTPS `APP_URL`, an invalid database protocol, or unsafe proxy configuration. Session cookies are HTTP-only, same-site, HTTPS-only, seven-day cookies; Express and `express-session` both honor Render's forwarded HTTPS protocol. PostgreSQL stores sessions in `user_sessions`.

### 4. Configure Brevo

1. Add an individual sender in Brevo under **Settings → Senders & IP → Senders**.
2. Confirm the verification message sent to that address. Authenticate a domain later for stronger deliverability.
3. Create an API key under **Settings → SMTP & API → API Keys**.
4. Add the key to Render as `BREVO_API_KEY` and set `EMAIL_FROM` to the exact verified sender, such as `Griv <your-email@example.com>`.
5. Set `APP_URL` before testing invitations because public accept/decline links are built from it.
6. Send a controlled invitation to an address you own and confirm the attempt appears in `notification_logs` and the message is received.

Production refuses to treat console previews as delivered email. Failed sends are logged with bounded retry metadata and without API keys.

### 5. Restrict the Google Maps browser key

1. Use a dedicated key for this browser application.
2. Set **Application restrictions** to **Websites** and add only the exact production HTTPS origin patterns that load Griv. Add local origins only to a separate development key.
3. Set **API restrictions** to **Maps JavaScript API** and the Places API variant used by the configured autocomplete implementation.
4. Configure billing alerts and quota limits, test that an unapproved origin is rejected, and rotate the key if unauthorized use is detected.
5. Store the public browser key as `GOOGLE_MAPS_BROWSER_KEY`. Do not use a server key or unrestricted key in this variable.

### 6. Configure scheduled processing

Create a Render Cron Job from the same repository for missed workouts:

| Field         | Value                          |
| ------------- | ------------------------------ |
| Build command | `npm ci`                       |
| Command       | `npm run workouts:mark-missed` |
| Schedule      | `15 * * * *`                   |

Render cron schedules use UTC. The hourly job evaluates each account using its saved timezone and is idempotent. Give the cron service its own `DATABASE_URL`, `DATABASE_SSL_REJECT_UNAUTHORIZED`, `APP_URL`, `BREVO_API_KEY`, and `EMAIL_FROM` environment values. It does not need `CRON_SECRET` because it runs the command directly.

If an external scheduler is used instead, send an HTTPS `POST` to `/internal/cron/missed-workouts` with `Authorization: Bearer <CRON_SECRET>`. Never put the secret in the URL. Configure a separate daily job for `npm run locations:cleanup` so location-retention settings are enforced.

### 7. Backups and recovery

- Enable the provider's available point-in-time recovery or branch restore feature and choose a retention window based on reviewed business and privacy requirements.
- Create encrypted logical backups with `pg_dump` over a direct, non-transaction-pooled connection. Store them outside the database provider under restricted access.
- Back up before every migration that removes or rewrites data.
- Define recovery-point and recovery-time targets, assign an owner, and test a restore into a non-production database regularly. A backup is not verified until it has been restored successfully.
- Ensure backup retention is consistent with Griv's location-data deletion commitments; provider backups require a separate retention policy.

### 8. Deploy and verify

- [ ] Tests, coverage, lint, and formatting pass for the exact commit.
- [ ] Privacy and terms placeholders have received required legal review.
- [ ] Database backup or restore point exists.
- [ ] `npm run db:migrate` completes successfully.
- [ ] Render starts the service with `npm start` and `/health` returns `200`.
- [ ] Registration, login, logout, secure cookies, gym setup, and a controlled check-in work over HTTPS.
- [ ] Brevo delivery and Google Maps restrictions work from the production origin.
- [ ] Missed-workout and location-retention jobs are enabled and monitored.
- [ ] Render log output is valid single-line JSON and contains request IDs without passwords, tokens, email contents, or coordinates.
- [ ] Alerts exist for failed deploys, unhealthy instances, cron failures, database capacity, email failures, and Maps quota anomalies.

### 9. Rollback

Application rollback and database rollback are separate operations:

1. Stop traffic-changing work and capture a database backup or provider restore point.
2. If the migration is backward compatible, use Render's rollback/redeploy support to restore the previous application revision without changing the database.
3. If the latest database migration must be reversed, review its `.down.sql` file for data loss, place the app in maintenance mode if necessary, and run `npm run db:rollback:last` exactly once against the intended production database.
4. Redeploy the compatible application revision, verify `/health`, authentication, and the affected workflow, then monitor errors and database state.
5. If a down migration is unsafe or data has already been lost, restore through the provider's tested backup/PITR procedure instead of repeatedly running rollback commands.

Never run the legacy `npm run db:rollback` command against production; it removes the complete application schema.

## Known limitations

- **Not suitable for public launch without legal review:** the privacy and terms pages are explicit placeholders.
- Browser geolocation can be denied, inaccurate, or spoofed by a modified device/browser. Griv recomputes distance and verified time on the server but cannot prove device integrity or guarantee physical presence.
- Mobile browsers commonly suspend JavaScript and location access when the tab closes, moves to the background, or the phone locks. Verified time pauses because Griv intentionally performs no background tracking.
- Schedule records are current-state rows rather than effective-dated history. Editing required weekdays can change how older dates are interpreted by historical streak and missed-workout calculations. A versioned schedule model is required before relying on Griv for consequential compliance or rewards.
- Missed-workout reconciliation and coordinate deletion depend on separately monitored scheduled jobs. They do not run merely because a user visits a page.
- Email delivery depends on Brevo, gym search depends on Google Maps, and authentication/session/workout features depend on PostgreSQL availability.
- Password reset and email-address changes are not implemented.
- Location verification requires an open active-workout page and samples no more than 45 seconds apart; intermittent mobile connectivity can prevent otherwise valid time from counting.
- The test suite requires a dedicated PostgreSQL database to exercise schema and repository integration. Unit and route tests do not replace that database verification.
- The `site/` directory is a separate visual preview and is not the production Express application. It should be removed or explicitly maintained to avoid product drift.
