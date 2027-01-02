# GitScope

[![GitScope CI](https://github.com/FahimZahin/gitscope/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/FahimZahin/gitscope/actions/workflows/ci.yml)

### GitHub Analytics Dashboard

GitScope is a full-stack developer analytics platform designed
to explore GitHub profiles, repository performance, contribution
patterns and programming language usage.

## Project Status

Under active development.

## Technology Stack

| Technology | Purpose |
|---|---|
| React | User interface |
| TypeScript | Type safety |
| Vite | Frontend development |
| Java 21 | Backend development |
| Spring Boot | REST API |
| Maven | Dependency management |
| Oxlint | Code quality |
| JUnit | Backend testing |

## Development Roadmap

- [x] Project initialization
- [x] React and TypeScript setup
- [x] Spring Boot setup
- [x] Development proxy configuration
- [x] Responsive dashboard
- [x] Dark and light themes
- [x] GitHub API integration
- [x] Developer profile analytics
- [x] Repository analytics (public repositories)
- [x] Contribution heatmap
- [x] Primary language breakdown by repository count
- [x] Commit frequency analysis
- [x] Developer comparison
- [x] Saved developer profiles (browser bookmarks)
- [x] GitHub authentication
- [x] PostgreSQL integration
- [x] Developer analytics history
- [x] Exportable reports
- [x] Docker containerization
- [x] CI/CD automation
- [x] GitHub API rate-limit resilience
- [ ] Production deployment (image prepared; live hosting pending)

## Project Structure

    gitscope/
        frontend/       React application
        backend/        Spring Boot application
        database/       Planned database scripts
        docs/           Planned documentation
        scripts/        Planned automation scripts

## Getting Started

### Prerequisites

- Java 21
- Node.js 24 LTS (includes native TypeScript support for tests)
- npm
- Git

### Clone Repository

    git clone https://github.com/FahimZahin/gitscope.git
    cd gitscope

### Start Backend

From the repository root, run the following commands.

    Set-Location backend
    .\mvnw.cmd spring-boot:run

### Start Frontend

Open another terminal at the repository root.

    Set-Location frontend
    npm.cmd ci
    npm.cmd run dev

## Local Development

| Service | Address |
|---|---|
| Frontend | http://127.0.0.1:5174 |
| Backend | http://127.0.0.1:8082 |
| Health Check | http://127.0.0.1:8082/actuator/health |

## Repository analytics

The overview loads public repositories for the selected GitHub username using
`GET /api/v1/github/users/{username}/repositories`. The backend caches results
for five minutes and requests at most three pages of 100 repositories ordered
by latest update. A visible notice identifies truncated results.

The language chart counts each loaded repository's primary language; it is
not a measure of source-code bytes. Unclassified repositories are excluded from
the percentage denominator. Contribution activity uses the authenticated GitHub GraphQL contribution calendar.

Repository analytics load independently so failures do not hide profile statistics.
The Overview and dedicated Repositories page show total received stars and forks,
original/forked and archived/non-archived counts, and the most starred project.
The Repositories page supports search, language, origin, archive status, sorting,
pagination and a 3/6/12-month UTC timeline. The timeline counts each repository's
creation and latest update dates once, not historical commits or update events.
The Languages page displays the same primary-language breakdown.
All totals refer to the loaded public repository set, including forks and archives.

## Contribution analytics

The Overview and Contributions pages use
`GET /api/v1/github/users/{username}/contributions` to retrieve the last year of
daily contribution counts and intensity levels provided by GitHub's GraphQL API.
GitHub may include leading calendar days for week alignment; validation accepts
up to 54 weeks of dates while preserving the entire returned calendar.
The backend caches results for five minutes. The calendar shows actual contribution
counts, active days, the longest consecutive streak within the returned calendar,
and the highest activity day. Missing days are not treated as zero.

GraphQL requires GitHub authentication. Sign in via GitHub OAuth (see below), or build the backend and use the existing
`scripts/Start-Backend.ps1` script from the repository root after signing in with
GitHub CLI. The token stays on the backend, and unauthenticated startup still
supports profile and repository analytics but cannot load the contribution calendar.
Calendar counts can include restricted contributions visible to the authenticated
account. Keep the development service bound to localhost; these are not commit-only
counts. GitHub may restrict visibility or delay contribution updates.

## Commit activity analytics

The Contributions page also uses
`GET /api/v1/github/users/{username}/commit-activity` for 12 calendar months of
GitHub-recognized commit contributions. One authenticated GraphQL request uses
12 explicitly bounded UTC month aliases, with a five-minute backend cache.
The final month is month-to-date. The 3/6/12-month filters are local; averages and
month-over-month comparisons use completed months only.

Counts are contributions visible to the authenticated viewer, not a full Git
history audit. The API returns per-month repository counts and restricted
contribution counts separately. Restricted activity cannot be assumed to be
commits. Failed or incomplete upstream responses produce an error, not fake zero
months. Like the heatmap, this requires GitHub OAuth sign-in or authenticated local startup.

## Developer comparison

Open Compare and provide two distinct GitHub usernames. The page uses the existing
profile, repositories, contribution calendar and commit activity APIs sequentially,
so there is no new backend dependency or endpoint. The initial developer is
prefilled from the current dashboard profile. Requests start only on form submission
and can be cancelled.

The page compares public profile counts, loaded repository metrics, primary
language shares, common reported contribution dates and shared completed UTC
commit months. A minus B is a numeric difference, not a developer quality score.
Repository differences are withheld if either repository list is truncated.
Unavailable sources remain separate from genuine zero counts, failed profile
lookups skip only that developer, and HTTP 429 stops remaining requests.
Contribution and commit comparisons require GitHub OAuth sign-in or authenticated local startup.

## Saved profiles

Bookmark a loaded GitHub developer from the profile or comparison card. Saved
profiles can be filtered, sorted, removed and reopened using the normal live
profile API. Select two bookmarks to prefill the Compare page; comparison data
loads only when submitted.

Bookmarks are stored in this browser using localStorage with a 100-profile limit,
case-insensitive username deduplication, validation of stored records, and
synchronization between tabs on the same origin. Only username, display name,
GitHub avatar URL and bookmark time are stored; no credentials or analytics
snapshots are retained. If browser storage is unavailable, bookmarks work for
the current session and show a warning. Guest and CLI-mode bookmarks do not sync between devices or accounts. OAuth
accounts can use PostgreSQL storage when configured (see below). Clearing browser
site data removes browser-only bookmarks, not account bookmarks.

## GitHub OAuth authentication

GitScope supports optional account sign-in using GitHub's OAuth authorization code
flow. Create a GitHub OAuth App under Settings → Developer settings → OAuth Apps.
For the default Vite development URL, use:

- Application name: GitScope Local
- Homepage URL: `http://127.0.0.1:5174/`
- Authorization callback URL: `http://127.0.0.1:5174/api/auth/github/callback`

Generate a client secret and set the two environment variables in the backend
PowerShell terminal only. Never place the secret in frontend variables, files,
Git commits, or screenshots. From the repository root, after building the backend:

    $env:GITSCOPE_GITHUB_CLIENT_ID = Read-Host "GitHub OAuth Client ID"
    $Secret = Read-Host "GitHub OAuth Client Secret" -AsSecureString
    $env:GITSCOPE_GITHUB_CLIENT_SECRET = [System.Net.NetworkCredential]::new("", $Secret).Password
    Remove-Variable Secret
    try { java -jar .\backend\target\gitscope-0.0.1-SNAPSHOT.jar } finally { Remove-Item Env:GITSCOPE_GITHUB_CLIENT_ID, Env:GITSCOPE_GITHUB_CLIENT_SECRET -ErrorAction SilentlyContinue }

In a separate terminal, start the frontend and open exactly
`http://127.0.0.1:5174/` (not localhost or another port). Click Sign in.
The Vite proxy forwards all /api requests to the backend. The Settings page shows
the signed-in account, My profile, and Sign out. Sign out invalidates the
GitScope session but does not revoke GitHub authorization or sign out of GitHub
itself; revocation is available in GitHub's Authorized OAuth Apps settings.

OAuth requests only the `read:user` scope (no repository write or private
repository scope). GitHub may limit contributions visible to that permission.
State and S256 PKCE protect the OAuth callback; state expires after ten minutes
and is consumed on callback. The access token stays in server memory, the session
ID rotates on login, logout requires a CSRF token, and the session cookie is
HttpOnly and SameSite=Lax. Sessions expire after 30 minutes without requests or
when the backend restarts. API responses use no-store and analytics cache keys
are isolated per OAuth login. Search history stays browser-local; bookmarks can
use PostgreSQL when enabled.

The existing CLI token script remains usable when neither OAuth credential is
configured. If either OAuth variable is set, the CLI fallback is disabled so
anonymous users cannot access a developer's CLI token. In OAuth mode, unsigned
users can still search public profiles and repositories subject to GitHub limits.

This is a localhost development setup, not a hardened production deployment.
For any public deployment use HTTPS, set `GITSCOPE_COOKIE_SECURE=true`, register a
matching HTTPS callback and set `GITSCOPE_GITHUB_CALLBACK_URL`, serve frontend and
API from one origin, and review session storage, rate limiting, proxy settings,
and secret management before exposing the service. The OAuth app secret and
tokens must never be committed.

## PostgreSQL persistence (Phase 8)

Optional PostgreSQL storage persists the GitHub numeric account ID, username,
display name, avatar URL and first/last login timestamps. Login upserts the account
by its stable ID, not by username. OAuth tokens, client secrets, session cookies,
and search history are **not** stored in PostgreSQL. Phase 9 adds explicitly captured public analytics snapshots.

When configured, bookmarks saved while signed into GitHub OAuth belong to that
account and survive backend restarts, browser changes and sign-outs. Guest and
CLI-mode bookmarks remain in browser storage; existing local bookmarks are not
automatically uploaded, overwritten or deleted. Sign out to access the browser-only
list. The Saved profiles page has a Refresh bookmarks action for changes made
on another device. The maximum remains 100 per account. Bookmarked developer
usernames are snapshots and may become stale if the bookmarked developer renames
their account.

### Database setup

Use PostgreSQL 17, locally or with Docker Desktop running Linux containers.
The following PowerShell commands create a dedicated local PostgreSQL container
on port 15432 with a named volume. Run this creation once; on later starts use
`docker start gitscope-postgres` and reuse the original database password.

    $DbSecret = Read-Host "Choose a PostgreSQL password" -AsSecureString
    $env:POSTGRES_PASSWORD = [System.Net.NetworkCredential]::new("", $DbSecret).Password
    $env:GITSCOPE_DATABASE_PASSWORD = $env:POSTGRES_PASSWORD
    Remove-Variable DbSecret
    docker run --name gitscope-postgres --env POSTGRES_USER=gitscope --env POSTGRES_DB=gitscope --env POSTGRES_PASSWORD --publish 127.0.0.1:15432:5432 --volume gitscope-postgres-data:/var/lib/postgresql/data --detach postgres:17
    Remove-Item Env:POSTGRES_PASSWORD
    docker exec gitscope-postgres pg_isready -U gitscope -d gitscope

Set these variables in the backend terminal (never in the frontend):

    $env:GITSCOPE_DATABASE_URL = "jdbc:postgresql://127.0.0.1:15432/gitscope"
    $env:GITSCOPE_DATABASE_USER = "gitscope"

If opening a new terminal, read the original database password with
`Read-Host -AsSecureString` and set `GITSCOPE_DATABASE_PASSWORD` as above.
Use the GitHub OAuth startup commands in the previous section in the same
terminal. When a PostgreSQL URL is configured, startup creates or verifies the account, bookmarks and history tables and
an index from `backend/src/main/resources/db/schema.sql` (idempotent initial
schema). If PostgreSQL is unavailable or permissions are incorrect, startup
fails instead of silently losing data. Without the URL the original local
mode is unchanged. The PostgreSQL driver is Maven-managed.

Account bookmark endpoints (all require an OAuth session and the session's
`X-GitScope-CSRF` header; owner ID is never accepted from the client):

- `GET /api/saved-profiles`: account bookmarks.
- `PUT /api/saved-profiles/{username}`: idempotent save/refresh of name and avatar.
- `DELETE /api/saved-profiles/{username}`: idempotent removal.

Server-side validation, parameterized SQL, unique owner/username keys and
transactions with account-row locking enforce isolation and the bookmark limit.
Every database operation uses a bounded JDBC connection; pooling and versioned
schema migrations are future production improvements. Keep PostgreSQL bound
to loopback and preserve the named volume; deleting the volume deletes the data.
When deploying publicly, configure a restricted database role, encrypted DB
connections, backups and secret management.

An opt-in integration test runs against a **separate test database**, not the
normal application database:

    docker exec gitscope-postgres createdb -U gitscope gitscope_test
    $env:GITSCOPE_TEST_DATABASE_URL = "jdbc:postgresql://127.0.0.1:15432/gitscope_test"
    Set-Location backend
    .\mvnw.cmd clean verify
    Remove-Item Env:GITSCOPE_TEST_DATABASE_URL

The test verifies account isolation, persisted bookmarks after reconnect,
username changes, case-insensitive deduplication, and the per-account limit.
Without the test URL, the integration test is skipped.

## Developer analytics history (Phase 9)

Sign in with GitHub, enable PostgreSQL, then open **Analytics history** from the
sidebar. Enter a GitHub username and choose Capture snapshot. This obtains public
profile and public repository metrics server-side through the existing GitHub
services (cached for up to five minutes). No client-submitted statistics or owner
IDs are accepted. The history table is added automatically when the database-enabled
backend restarts; existing Phase 8 data remains intact.

- Recorded metrics: followers, following, public repositories, public gists, total
  received stars and forks from public repositories (including forks and archives).
- The UTC date and observation time are stored. A later capture on the same UTC
  date updates that observation, rather than creating another row.
- Each account can track up to 20 developers. The newest 365 captured days per
  developer are retained; older rows are pruned after a capture. Delete history
  removes the selected series for the signed-in account only.
- Series are case-insensitive usernames. A renamed or reused developer username
  may create a different series or refer to a different developer; this is not
  identity-linked tracking.
- Stars and forks remain null when repository coverage is capped, inconsistent
  with the public repository count, or contains duplicates or invalid counts.
  Missing values are not treated as zero.
- The dashboard offers 30-day, 90-day and all-observation ranges, observed changes
  from first to last capture, a time-spaced scatter plot, and a snapshot table.
  Missing dates are not filled or estimated. No earlier data is backfilled and no
  scheduled captures run in the background. Commit and contribution histories
  remain separate existing GitHub analytics features.

The endpoints are `GET /api/analytics-history/{username}` to read,
`POST` to capture, and `DELETE` to remove the selected series. All require the
OAuth session and its CSRF header. The account row is locked during writes,
and history is private to the account. The PostgreSQL integration test uses
the existing optional `GITSCOPE_TEST_DATABASE_URL` with a separate test database
and verifies same-day updates, retention, limits, deletion and ownership.

## PDF and CSV report export (Phase 10)

Use the CSV or PDF buttons on the loaded profile, repository analytics, language
breakdown, contribution calendar, commit activity, developer comparison or
analytics history. Each download includes its report title, UTC export timestamp,
column labels and coverage notes. Repository exports contain all loaded rows,
commit exports respect the selected month range, and history exports respect the
selected observation range. Comparison reports contain the displayed metric tables.

- CSV uses UTF-8 with a BOM, quoted fields and CRLF line endings for spreadsheet
  compatibility. Formula-like text receives a protective apostrophe; actual
  numeric differences remain numbers. Unknown values are empty, not zero.
- PDF is a landscape A4 table report with repeated headers and page numbers.
  Unknown values are marked N/A. Standard PDF fonts support Latin-1 text;
  unsupported characters appear as question marks. Use CSV for full Unicode.
- Exports are generated locally in the browser from loaded data. They do not
  request more GitHub data, send an export to a server or include OAuth tokens.
  Reports can include account-visible analytics; share them carefully.
- Exports are data tables, not dashboard screenshots or chart images. No new
  backend configuration or dependencies are required.

## Docker containerization (Phase 11)

The local Docker stack runs a Java 21 Spring Boot backend, a Node 24 build
with a static Nginx frontend, and PostgreSQL 17. Only the frontend is
published to the host, on `127.0.0.1:5174`. Nginx serves the SPA and
forwards API requests and the health endpoint to the backend on the Docker
network. PostgreSQL is on a separate internal network. The existing OAuth
callback URL stays the same:

`http://127.0.0.1:5174/api/auth/github/callback`

### Switch from the Phase 8 standalone PostgreSQL container

Stop the local Vite and Java processes (Ctrl+C in their terminals) before
starting the stack. Start Docker Desktop in Linux container mode. If migrating
the Phase 8 database, back it up before stopping the standalone container
(run while that container is running):

    docker exec gitscope-postgres pg_dump -U gitscope -Fc -f /tmp/gitscope-before-compose.dump gitscope
    docker cp gitscope-postgres:/tmp/gitscope-before-compose.dump "$HOME\Downloads\gitscope-before-compose.dump"
    docker stop gitscope-postgres

Check each command succeeds before continuing. Keep the backup private.
Compose uses the **existing external named volume** `gitscope-postgres-data`
rather than creating a new database; the standalone container must remain
stopped while Compose uses that volume. Never run two PostgreSQL instances
against the same files. Do not delete the old container or volume to migrate.
For a fresh installation only, create the external volume with
`docker volume create gitscope-postgres-data`.

### Build and run

From the repository root in Windows PowerShell, enter the **original**
PostgreSQL password (a new password for a fresh volume only) and your existing
OAuth credentials. Both OAuth credentials can be omitted for anonymous mode.

    $DbSecret = Read-Host "PostgreSQL password" -AsSecureString
    $env:GITSCOPE_DATABASE_PASSWORD = [System.Net.NetworkCredential]::new("", $DbSecret).Password
    Remove-Variable DbSecret
    $env:GITSCOPE_GITHUB_CLIENT_ID = Read-Host "GitHub OAuth Client ID"
    $Secret = Read-Host "GitHub OAuth Client Secret" -AsSecureString
    $env:GITSCOPE_GITHUB_CLIENT_SECRET = [System.Net.NetworkCredential]::new("", $Secret).Password
    Remove-Variable Secret
    docker compose config --quiet
    docker compose up --build --wait --wait-timeout 180

Open `http://127.0.0.1:5174/`. Docker builds the backend with Maven verify
(database integration tests requiring a separate database remain opt-in)
and the frontend with npm ci, lint, tests and the production build. The stack
waits for database and backend health before starting dependent services.
No host Java or Node process is needed.

    docker compose ps
    powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\Test-Docker.ps1

The smoke test checks all three container health states, frontend HTML,
proxied backend health, anonymous session, database mode and no-store API
headers. Manually sign in, check saved profiles and history, and test exports.

Use `docker compose logs --tail 100 backend` for backend startup problems.
The database password and OAuth credentials are provided to containers at
runtime only, not built into images or committed. They are visible to users
with Docker inspection privileges; never share container inspection output or
unredacted Compose config. Re-enter the credentials in new PowerShell sessions
before Compose commands that load the configuration.

### Stop, restart or return to standalone development

    docker compose down

This removes the Compose containers and networks but preserves the external
volume. To start again, set the same required environment variables and run
`docker compose up --build --wait --wait-timeout 180`. To return to the Phase 8
setup, first bring Compose down, then run `docker start gitscope-postgres` and
start the original local backend and frontend. Do not delete the volume.

Sign-in sessions are held in backend memory, so container restarts require
sign-in again. Bookmarks and history survive. This is a local HTTP deployment,
not a production security configuration; public deployment requires TLS,
secure cookies, managed secrets, backups and additional hardening.

## GitHub Actions CI/CD (Phase 12)

The [GitScope CI workflow](.github/workflows/ci.yml) runs on pushes to
`main`, pull requests targeting `main`, and manual dispatches from the Actions
tab. It uses GitHub-hosted Ubuntu runners, Java 21 and Node 24.

| Job | Checks |
|---|---|
| Backend and PostgreSQL tests | Maven verify, including both persistence integration tests against a fresh PostgreSQL 17 service |
| Frontend lint, tests and build | Locked npm install, Oxlint, Node tests and production build |
| Docker Compose smoke tests | After both checks pass, build the images, start a fresh stack, check health and proxied frontend/API responses |
| Production image build | Check production startup configuration and build the single-origin deployment image |

The backend job verifies that neither database integration test was skipped.
The Compose job creates a disposable volume on its own runner; it never
connects to your local PostgreSQL instance. Its password is a CI-only test
value, and GitHub OAuth is disabled for smoke testing. No personal access
token, OAuth credentials or repository secrets are needed. The real GitHub
OAuth login and live GitHub data access remain manual checks.

Successful backend and frontend jobs upload the executable JAR and production
frontend assets as downloadable workflow artifacts (retained for seven days).
Backend test reports are also uploaded when available, including after test
failures. This provides continuous integration and build artifact delivery;
it does not publish Docker images or deploy to a production server.

Open the repository's Actions tab to inspect runs, view logs and download
artifacts. To check the latest run from PowerShell with GitHub CLI installed:

    gh run list --workflow ci.yml --limit 5
    gh run watch --exit-status

The second command prompts for a run when no run ID is provided. To manually
trigger a new build, use `gh workflow run ci.yml --ref main` after the workflow
has been pushed to the default branch. Workflow permissions are read-only for
repository contents, and checkout does not retain the GitHub token.

## Production deployment preparation (Phase 13)

The root `Dockerfile.production` builds React, copies its generated assets
into Spring Boot's static resources, and packages the API and frontend into
one executable JAR. It is separate from the local Docker Compose stack,
which is unchanged. Use a hosting service that supplies HTTPS ingress and
forwards requests to one container port. Internal application traffic uses
HTTP behind that ingress. The image runs Java as a non-root user.

### Build and verify locally

From the repository root:

    docker build -f Dockerfile.production -t gitscope:production .

GitHub Actions also checks the startup configuration and builds the image.
The production entrypoint requires a managed database and HTTPS OAuth callback;
it intentionally cannot be started with the old localhost database or HTTP
OAuth callback. The original Compose stack is still the local test environment.

### Configure the hosting platform

For example, create a Docker web service on Render from this repository, with
branch `main`, repository-root build context, Dockerfile path
`./Dockerfile.production`, and health check path `/actuator/health`.
Keep automatic deploys disabled until the workflow has passed, and deploy
the verified commit manually. Choose a plan after checking its resource
limits and costs. A free web service is suitable for a portfolio demo but
may have cold starts; do not use an expiring database as durable storage.
Use one instance while sessions remain in memory.

Create a separate managed PostgreSQL database (e.g. Neon or another provider
with TLS and a publicly trusted certificate). Use a direct connection hostname,
a dedicated database and a role allowed to create and use the GitScope tables.
Do not copy the local database or its credentials to the cloud automatically.
The entrypoint constructs the JDBC URL with `sslmode=verify-full` and the Java
trust store to validate the database hostname and certificate. Providers with
self-signed/private certificates need a trusted CA configuration before they
can be used; do not disable certificate checks to make a connection work.

Create a separate GitHub OAuth App for the actual HTTPS hosting URL. Use
the service's exact URL as the homepage, and append
`/api/auth/github/callback` for the authorization callback. Keep the local
OAuth app for localhost development.

Set these variables in the hosting dashboard, not in Git or build arguments:

| Environment variable | Value |
|---|---|
| PORT | Hosting platform's port (defaults to 8080 if unset) |
| GITSCOPE_DATABASE_HOST | Managed database hostname, without scheme |
| GITSCOPE_DATABASE_PORT | Database port (defaults to 5432) |
| GITSCOPE_DATABASE_NAME | Separate managed database name |
| GITSCOPE_DATABASE_USER | Managed database role |
| GITSCOPE_DATABASE_PASSWORD | Managed database password |
| GITSCOPE_GITHUB_CLIENT_ID | Production OAuth client ID |
| GITSCOPE_GITHUB_CLIENT_SECRET | Production OAuth client secret |
| GITSCOPE_GITHUB_CALLBACK_URL | Actual HTTPS application origin plus /api/auth/github/callback |

The startup script rejects missing configuration, constructs an encrypted
database connection, sets secure cookies and removes any developer CLI token.
Secrets are runtime-only. The production profile uses the platform port
and gracefully shuts down the process. The HTTPS ingress must sanitize
forwarded headers, and it must not log OAuth callback query strings.

After deployment, verify the homepage, static assets, `/actuator/health`,
`/api/auth/session`, GitHub sign-in and sign-out, stored profiles, history
capture, and exports. The health endpoint checks application health; it is
not a continuous database connectivity monitor. Confirm persistence across
a redeploy and configure provider backups, spending limits, rate limiting
and monitoring before inviting public traffic. Production login sessions
are not shared across replicas and are lost on a restart. Live deployment
requires a hosting account and its actual assigned URL; the repository alone
does not create a public service or incur hosting charges.

## API rate-limit resilience (Phase 14)

GitScope honors GitHub's HTTP 429 and rate-limit-indicated HTTP 403 responses,
and GraphQL `RATE_LIMITED` errors. The shared GitHub API client tracks
cooldowns using the `Retry-After` and exhausted-budget `X-RateLimit-Reset`
headers. If timing information is absent or invalid, GitScope waits at least
60 seconds. Abnormal hints are bounded to 24 hours. A final successful
response with zero remaining requests is still returned and cached; only
subsequent uncached upstream requests are blocked.

A bounded in-memory cooldown cache isolates anonymous/local and OAuth login
namespaces and REST versus GraphQL. The guard does not store GitHub access
tokens. It does not automatically retry upstream requests, sleep server
threads, or bypass GitHub quotas. In-flight requests may finish after a
cooldown begins; the cache is per backend process/login, not a distributed
quota manager or a public abuse-prevention rate limiter. Ordinary HTTP 403
responses without rate-limit headers are still treated as upstream failures.

The API sends HTTP 429 with a numeric `Retry-After` header. The Overview
error screen shows a local countdown, disables retry while it is active,
and offers GitHub sign-in when OAuth is configured and the visitor is
anonymous. Other analytics errors include an estimated minimum wait,
while cached successful responses remain available. Authentication uses
the signed-in user's own GitHub allowance; it does not guarantee immediate
success if that allowance is also exhausted.

New backend tests cover header parsing, independent API families, blocked
requests, cooldown expiry and response headers; frontend tests cover
countdown parsing, bounds and formatting. This change requires rebuilding
the backend and frontend containers. It does not modify PostgreSQL tables,
existing OAuth settings or the production hosting configuration.

## Local monitoring and observability (Phase 15)

The optional monitoring overlay adds Prometheus and a provisioned Grafana
dashboard while leaving normal Compose and production hosting unchanged.
It uses the existing PostgreSQL volume and adds separate monitoring volumes.
Prometheus scrapes every 15 seconds, retaining up to seven days of samples
with a 512 MB size-retention target.

From the project root in Windows PowerShell, load the existing database
password and OAuth variables as for normal Compose. Choose a separate Grafana
administrator password (at least 12 characters), and start the stack:

    $GrafanaSecret = Read-Host "Grafana administrator password" -AsSecureString
    $env:GITSCOPE_GRAFANA_PASSWORD = [System.Net.NetworkCredential]::new("", $GrafanaSecret).Password
    Remove-Variable GrafanaSecret
    docker compose -f compose.yaml -f compose.monitoring.yaml config --quiet
    docker compose -f compose.yaml -f compose.monitoring.yaml up -d --build --wait --wait-timeout 180
    powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\Test-Monitoring.ps1

- GitScope: http://127.0.0.1:5174/
- Prometheus: http://127.0.0.1:19090/
- Grafana: http://127.0.0.1:13000/ (username: admin; use the chosen password)
- In Grafana, open Dashboards → GitScope → GitScope — Application Overview.

The dashboard tracks scrape availability, application API throughput and
response codes, p95 API duration, JVM heap and CPU, GitHub outbound HTTP
attempts and response-header latency, cooldown events, and per-cache hit
ratio and size. A successful GraphQL HTTP exchange can still contain an
application-level error; GraphQL rate-limit errors are also counted by the
cooldown counter. No usernames, request URLs, OAuth tokens, or request
bodies are attached to the custom metrics. Traffic-dependent panels need
some normal app usage and multiple scrapes before showing rates.

The overlay also adds a lightweight PostgreSQL connectivity probe to the
application health endpoint. The metrics endpoint is reachable only within
the Compose app network; Nginx returns 404 for /actuator/prometheus.
Prometheus and Grafana are published only on the host loopback, and Grafana
requires sign-in. Do not publish these monitoring ports on the internet.
Production observability needs an authenticated private collector or hosting
provider integration; this overlay is not a public monitoring deployment.

Use the same Compose files and environment variables for subsequent commands.
Grafana initializes the administrator password only for a new Grafana data
volume. Later changes to its environment variable do not reset the password.
Keep passwords out of Git, shell history, and screenshots.

To stop monitoring without deleting any data:

    docker compose -f compose.yaml -f compose.monitoring.yaml stop prometheus grafana
    docker compose up -d --no-build --wait --wait-timeout 180 --remove-orphans

The second command restores the original backend exposure settings and removes
the stopped monitoring containers, but keeps both monitoring data volumes
and the external PostgreSQL volume. Do not use down -v or delete volumes.

CI exercises the overlay with disposable credentials, checks Prometheus
configuration and scrape health, checks JVM and cache metric availability,
checks Grafana health, and verifies that Nginx blocks metrics.

## Application security and abuse prevention (Phase 16)

The application admits API calls using process-local, one-minute windows
with separate budgets for analytics (120 per socket peer / 600 total),
OAuth (20 / 120), session checks (120 / 600), account routes (60 / 300),
and other API routes (60 / 300). The bounded peer cache holds at most 10,000
entries and expires idle entries; aggregate budgets remain independent of
that cache. Denied requests return 429, Retry-After, and an application
rate-limit marker; GitHub quota responses carry a separate marker so that
the UI does not incorrectly recommend OAuth sign-in for local throttling.

Nginx also limits actual edge peers to 10 requests per second plus a short
30-request burst and rejects request bodies over 16 KiB. The backend checks
both declared and actually read body sizes, including chunked requests,
rejects encoded bodies and ambiguous API paths, and caps request-target
length at 4,096 characters. Only the saved-profile PUT route needs a body.
Existing OAuth state/PKCE, session rotation and CSRF protections remain
in place. Multipart uploads are disabled. Health and metrics remain outside
API budgets.

Both serving modes send a restrictive Content Security Policy, frame denial,
nosniff, no-referrer and permissions policy headers; inline styles remain
allowed for charts. The HTTPS production profile additionally sends HSTS.
The development Vite server is not the production security boundary.

Forwarded headers are not trusted by the application for peer identity.
Behind Nginx or a managed ingress, backend per-peer budgets may be shared
by several visitors; the Nginx edge uses its direct peer independently.
Production ingress should enforce its own verified client-IP limits and
connection limits, terminate TLS, and prevent direct access to the backend.
These are process-local safeguards, not a distributed DDoS defense, and
restart with the process. Shared NATs, reverse proxies, and legitimate
bursts can also trigger throttling; tune the ingress for actual usage.

The Grafana dashboard includes application rejection rate grouped by fixed
route category and reason. No IP addresses, usernames, URLs, or secrets
are attached to those metric labels. Nginx-only rejections are not included.
Run the security smoke test after a successful rebuild of both services:

    powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\Test-Security.ps1

The smoke test checks response headers, oversized-body rejection, local
backend rate limiting and health availability. It does not contact GitHub
or modify accounts. CI runs the same checks. The probe consumes a loopback
OAuth budget for at most one minute, not a real user's browser session.

## Performance optimization and load testing (Phase 17)

Dashboard sections now load on demand through independent React lazy/Suspense
boundaries. The profile shell remains available while analytics code loads;
a failed chunk has a recovery button. The Vite build manifest is checked
after every production build, including Docker and GitHub Actions.
The initial static JavaScript import graph must stay under 550 KiB raw
and 180 KiB gzip. These limits exclude dynamically loaded panels, CSS,
fonts and runtime network traffic; they are not a total-page byte budget.

The local Nginx frontend compresses public fingerprinted JavaScript, CSS
and SVG assets above 1 KiB when the browser supports gzip. It does not
compress private API or OAuth responses. Production single-image hosting
can apply public-asset compression at its HTTPS ingress.

The existing bounded Caffeine caches coalesce concurrent misses for the
same normalized username and credential namespace. New tests exercise
concurrent requests against a local HTTP fixture, cache reuse, and retry
after a failed upstream call. For PostgreSQL bookmarks and analytics history,
an indexed existence check skips the aggregate limit count when updating
an existing record; new records still enforce the same limits within the
owner-locked transaction. No migration, credential or data changes are needed.

With Docker Compose and monitoring running, execute:

    powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\Test-Performance.ps1

The benchmark checks asset gzip, warms two safe endpoints and then sends
24 concurrent-workload requests per endpoint with concurrency 4:
application health and anonymous session status. It records success,
errors, nearest-rank p50/p95/p99, throughput and status counts in
performance-results/load-test.json. CI uploads that report and fails if
any measured request fails or p95 exceeds 2,500 ms. This is a deliberately
small regression smoke test, not a stress test or production capacity
estimate. It does not call GitHub or read/write authenticated account data;
existing security limits remain enabled. With the monitoring overlay,
health includes the PostgreSQL connectivity check.

A custom run may use -Requests 28 -Concurrency 6 -MaxP95Ms 3000.
Keep the test local and do not run multiple instances at the same time.
Latencies depend on hardware and background work; client-observed
completion times include network and client scheduling overhead.
The generated performance-results directory is ignored by Git.

## Advanced developer insights (Phase 18)

The Developer insights sidebar page shares the existing contribution-calendar
hook with Overview and Contributions. Switching between these pages for the
same loaded developer reuses the calendar rather than introducing a new
analytics endpoint. Select 30 days, 90 days, or the full returned calendar.
All calculations run locally on the already validated response; no database
migration, additional GitHub permission or external analytics service is needed.

The insights page shows total contributions, active-day rate, average per
reported day, the streak ending on the latest reported day, longest observed
streak, highest contribution day, weekday averages, and monthly totals.
Range boundaries use GitHub's returned date labels and UTC calendar arithmetic.
Missing dates are not zero and break observed streaks; the active-day rate
uses reported days as its denominator. Weekday means use observed occurrences,
including reported zeros, and weekdays with no observations are unavailable.
Monthly totals are marked partial when the selected range clips a month,
dates are missing, or the month contains the latest reported date.

A trend compares the most recent 28 reported calendar days before the latest
date against the preceding 28 days. All 56 dates must be present in the
selected range. The latest day is conservatively excluded because its count
may change; percentage change is unavailable when the prior count is zero.
This describes contribution activity, not code quality, hours or productivity.

CSV and PDF export include the selected period, coverage, consistency metrics,
weekday averages, monthly counts and the available trend. The reports may
include restricted activity visible to the signed-in viewer. No insights are
sent to a third party. Unit tests cover gaps, zeros, leap months, period
boundaries, ties and exported data.

## Testing

Run frontend verification from the frontend directory.

    npm.cmd run lint
    npm.cmd test
    npm.cmd run build

Run backend verification from the backend directory.

    .\mvnw.cmd clean verify

## Author

**FahimZahin**

[GitHub Profile](https://github.com/FahimZahin)

## Repository health analysis (Phase 19)

Open **Repository health** in the sidebar after selecting a GitHub profile.
The dashboard displays a sortable maintenance comparison, activity distribution,
repository age, last push/update ages, and open issues + pull requests. Filter
by name, activity status or original projects; CSV/PDF exports include the
filtered rows, while overview totals describe all loaded public repositories.

The maintenance signal is a heuristic, not a quality/security score: push
recency earns 80 points for 0–29 elapsed days, 55 for 30–89, 30 for 90–179,
and 10 for 180 or more. A non-blank description adds 20 points. Archived and
unknown-push repositories are unscored and excluded from the mean. Archived
projects are not considered inactive. Recent metadata updates are not pushes.
Inactivity is not evidence of abandonment, especially for stable projects.

The existing cached repository endpoint returns nullable `pushedAt`,
`issuesEnabled` and `openItems` from GitHub's repository metadata. Open items
combine issues and pull requests, even when issues are disabled; separate
counts are not inferred. Backlog counts do not affect scores. Unknown values
are not treated as zero. All results are public-only, limited to the existing
300-repository pagination cap; no per-repository requests are added.

Run backend Maven verification and frontend lint, tests and production build
before recreating the Docker services.

## Organization and public-member analytics (Phase 20)

Choose **Organizations** in the sidebar and search an organization login
(e.g. `microsoft`). The public portfolio includes repository totals, primary
language breakdown, searchable repositories, maintenance signals, and CSV/PDF
exports. The GitHub-reported public repository count is displayed separately
from the loaded sample.

The **Public members** tab loads membership only when requested. Search and
page through visible public members, open an individual profile, or select two
members to prefill the existing developer comparison. Individual comparison
is account-wide, not organization-specific contribution measurement. Members
with non-public membership and unsupported login formats are not represented.
This is not a list of private teams, employment, team permissions or roles.

Endpoints: `GET /api/v1/github/organizations/{organization}` and
`GET /api/v1/github/organizations/{organization}/members`. The first reads
public organization metadata and at most three 100-repository pages. The
second reads at most two 100-member pages from the public members endpoint.
The backend requests public repositories explicitly, excludes private/internal
repositories, deduplicates IDs/logins, reports pagination truncation, and never
follows arbitrary upstream pagination URLs. Both results use separate bounded
five-minute caches partitioned by the existing credential namespace. Existing
rate-limit protection applies. No OAuth scope escalation, database migration,
or per-member upstream request is required for these panels.

## Developer recommendations (Phase 21)

Open **Recommendations** after loading a developer profile. Rule-based advice
works without OpenAI credentials and uses the existing cached public repository
response. It focuses on non-archived original repositories, with unknown push
dates and unknown combined issue/PR counts kept separate. No code inspection,
quality rating, skill or productivity inference is performed.

Optional OpenAI advice requires a deliberate consent checkbox and click, a valid
GitHub OAuth session with CSRF protection, and a match between the selected
profile, authenticated username and the operator-configured `GITSCOPE_AI_OWNER`.
The backend sends only aggregate numeric/boolean public-repository metadata
(no username, repository names, source code, private contribution statistics,
GitHub tokens or user-supplied prompts). The HTTPS Responses API call uses a
server-only `GITSCOPE_OPENAI_API_KEY`, `store:false`, no tools or redirects,
a 30-second read timeout and 750 output-token limit. The model is configurable
with `GITSCOPE_AI_MODEL` (default `gpt-6.1-terra`). AI responses are plain text,
clearly labeled and not stored by GitScope. Provider fees and provider data
retention policies may still apply. API errors leave rule-based advice available.

Local Docker Compose passes these optional variables to the backend only.
Configure an API key in your PowerShell environment using a secure prompt,
never in source control, the frontend or screenshots. Set the owner to your
own GitHub username. Recreate the backend to apply changes. Leave the key and
owner empty to disable AI; no calls occur automatically. A process-local
limit of 10 attempted requests per UTC day and one simultaneous request reduces
cost exposure but resets on restart; it is not a billing cap. Configure
provider-side project usage alerts/limits and verify billing separately.

Routes: `GET /api/v1/github/users/{username}/recommendations` and
`POST /api/v1/github/users/{username}/recommendations/ai` (no body, valid
session and CSRF header required). No new dependencies or database migration.

## Repository monitoring and alerts (Phase 22)

Open **Repository monitor**, sign in with GitHub, load a developer's public
repositories, and add a selected repository to your watchlist. The initial
observation is a baseline, not an alert. Use **Check now** to compare the latest
available cached public metadata with the previous successful observation.
The inbox records changes to stars, forks, combined open issue/PR counts,
repository rename, newer push timestamps, archive status and crossing a
90-day inactivity threshold. Unknown values do not produce fabricated deltas.
If the repository cannot be found in the loaded list (including the 300-repo
cap), the last observation remains intact, and no deletion is inferred.

Each account can watch 20 repositories and retain the latest 200 change alerts.
Mark individual or all alerts read, filter unread alerts, and export the
filtered inbox. Removing a watch removes its associated alerts. Checks require
at least 60 seconds between observations of that repository. Data is cached
for up to five minutes, so changes are observations rather than real-time
notifications. There is no scheduled background polling, email delivery,
or persisted OAuth token; when signed out, no checks occur.

The schema initializer creates two new tables idempotently using the existing
PostgreSQL volume. Watch and alert writes are scoped to the authenticated
GitHub account, require the session CSRF header, and use the existing owner
transaction lock. No secrets or private repository data are stored.
The existing PostgreSQL CI test job exercises the new persistence integration
tests using its separate test database.

## Developer portfolio generator (Phase 23)

Search for a developer and open **Portfolio**. The builder uses the loaded
public profile and repositories, prioritizing up to six non-archived original
repositories by stars initially. Customize the title, introduction, theme,
public counts and up to eight featured projects. Forks and archived projects
are explicitly labeled. Language counts cover selected repositories only.

Export a self-contained, responsive HTML page (no scripts or remote assets),
Markdown suitable for a README after review, or a styled A4 portrait PDF with
three dark color themes, visual language counts, metric tiles, clickable GitHub
links and featured project cards. The PDF is generated locally using vector
graphics and standard Latin-1 fonts. For Unicode text, open the HTML export
and print to PDF from the browser. Verify the generated
content before publishing. Counts are snapshots and language labels are not
proof of proficiency. The loaded repository list may be capped at 300.

The editor is client-side: it does not write a GitHub repository, publish a
website, persist edits after leaving the page, or require a new API, database
migration or dependency. Only the existing public-profile API data is used.

## Advanced testing and quality assurance (Phase 24)

The existing Node unit suite has a coverage gate for the modules loaded by
those tests: at least 95% lines, 85% branches and 90% functions. This is not
whole-application coverage; React UI paths are exercised separately.

With Node 24, from frontend:

```powershell
npm.cmd ci --include=dev --bin-links=true
npm.cmd run lint
npm.cmd run lint:e2e
npm.cmd run test:coverage
npm.cmd run build
npx.cmd playwright install chromium --only-shell
npm.cmd run test:e2e
```

The Playwright suite hosts the built frontend on loopback port 4173, separately
from Docker on port 5174. Explicit fixtures stub all API requests, reject
unexpected writes and external traffic, and test profile search, missing
profiles, rate-limit cooldowns, bookmark persistence, portfolio downloads,
keyboard controls, and mobile navigation. The axe scan checks selected
semantic accessibility rules (labels, names, ARIA, alt text, landmarks);
it is not a comprehensive WCAG compliance audit. Browser diagnostics remain
under frontend/playwright-report and frontend/test-results. Open the HTML
report with `npx playwright show-report`. The test fixtures do not call
GitHub or require a real OAuth session. By default Playwright installs and
uses its own supported Chromium; a local executable can optionally be supplied
using GITSCOPE_TEST_CHROMIUM_PATH for restricted test environments.

With the local Compose stack running, execute from the project root:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\Test-ApiContracts.ps1
```

This checks real anonymous protected endpoints and invalid username errors
through Nginx, requiring the expected HTTP status, JSON error structure and
no-store headers. It does not mutate account data or contact GitHub. CI also
enforces that all three PostgreSQL integration suites execute rather than skip,
and uploads unit coverage, browser diagnostics, and existing backend reports.

## Public cloud deployment and custom domain (Phase 25)

The optional root render.yaml provisions a single free Render Docker web
service using the Phase 13 production image. It requests external PostgreSQL
and OAuth configuration in the dashboard, disables commit-triggered
deployments, and leaves the local Compose setup unchanged. No cloud database,
domain, account or paid subscription is created by this repository alone.

Follow [the public deployment runbook](docs/cloud-deployment.md) to configure
an external TLS-verified PostgreSQL database, production OAuth application,
public HTTPS origin and optional custom domain, then manually deploy a verified
commit. Verify the actual plan and costs before creating services.

From the repository root:

```powershell
node --test deploy/public-smoke.test.mjs
$Origin = Read-Host "Enter the actual HTTPS deployment origin"
node deploy/check-public.mjs $Origin
```

The first command tests the verifier using fixtures without external network
requests. The second checks a real deployment without completing GitHub login.
Perform manual OAuth/persistence verification before announcing a public release.

## Automatic repository monitoring and email (Phase 26)

Repository monitoring is manual by default. Existing watches are migrated
in place with automatic checks disabled; the database initializer adds
two columns idempotently and does not replace or delete any data.

An operator can enable the scheduler for **one numeric GitHub account ID**
by setting GITSCOPE_MONITOR_OWNER_ID to that authenticated account's ID.
The owner can opt each watch into automatic checks using the Repository
monitor page. Other accounts retain manual checks only. Use
`gh api user --jq .id` to retrieve your own signed-in account ID, and verify
that GitScope is signed in as the same account. Set the owner ID to 0 to
stop all automatic checks. Existing per-watch settings are retained until
turned off or the watch is removed.

A single running backend checks for one eligible watch every 15 minutes
(starting 15 minutes after startup). Each watch is eligible at least six
hours after its latest successful observation and previous automatic
attempt; with backlog, rate limits, downtime or a slow upstream it can take
longer. A database claim is committed before contacting GitHub, applies a
shared 15-minute cooldown across retained watches, and is revalidated under
the owner transaction lock before saving. Failed or missing observations do
not change the baseline and cannot imply a repository deletion. Automatic
checks use only anonymous public GitHub access (no persisted OAuth token or
local developer token) and the existing bounded cached repository list and
upstream rate-limit handling.

### Optional email notifications

GitScope can make a best-effort plain-text Resend email request after a new
automatic alert has been committed. Email is off unless explicitly enabled
with all required values; manual checks and unchanged observations never
send mail. The fixed recipient must be an address the operator controls and
consents to receive alerts at; no user-controlled addresses are accepted.
Use a verified sending domain and a limited sending-only API key, review
provider quotas/costs, and keep the key out of source control.

| Runtime environment variable | Purpose |
| --- | --- |
| GITSCOPE_MONITOR_OWNER_ID | Numeric authenticated GitHub account ID, defaults to 0/off |
| GITSCOPE_MONITOR_EMAIL_ENABLED | Explicit true enables mail, defaults to false |
| GITSCOPE_MONITOR_EMAIL_API_KEY | Resend sending-only key (secret) |
| GITSCOPE_MONITOR_EMAIL_FROM | Single verified sender email address |
| GITSCOPE_MONITOR_EMAIL_TO | Single operator-controlled recipient address |

Set these in the backend PowerShell/Compose environment or the hosting
dashboard and recreate the backend. Do not add secrets to render.yaml.
A failed email attempt is logged without recipient, credentials or provider
response details; the committed alert remains in the inbox. There is no
persistent email retry queue or delivery receipt, and shutdown between
commit and send can miss an email. The in-app inbox is authoritative.
Disabling automation stops future claims and prevents in-flight observations
from saving if the watch is disabled at commit time; an email already
being sent may finish. Keep a single backend instance. Render's sleeping
free service cannot check while stopped. Do not use synthetic traffic to
avoid the hosting provider's sleep policy.

See https://resend.com/docs/api-reference/emails/send-email for the email
API and https://resend.com/docs/dashboard/api-keys/permissions for key
permissions.

### Verification

Run the existing backend Maven and frontend test suites. PostgreSQL
integration tests exercise default opt-out, claim timing, persistence across
store instances, suppression of duplicate observations, and disabling a
watch during a scheduled check. Scheduler and email tests use fake metadata
and a local HTTP server; no real GitHub API calls or external emails are
made by tests. A real delivery requires separately configured credentials,
a verified sender and a changed repository observed after an automatic
check becomes eligible.

## Interactive developer leaderboard (Phase 27)

Open **Leaderboard** to select between two and six distinct GitHub usernames.
Add developers manually or from existing bookmarks; remove participants,
choose a metric, and explicitly select **Rank developers**. The panel does
not initiate a background crawl, persist your group, or maintain a global
leaderboard. Switch metrics and run again to obtain a new snapshot.

Available metrics:

- **Followers** and **Public repositories**: values from the GitHub profile.
- **Repository stars** and **Repository forks**: sums across the loaded
  public repositories, including forks and archived repositories. If the
  list is truncated, duplicated, or differs from the reported profile count,
  that developer is unranked rather than assigned an incomplete sum.
- **90-day contributions**: sums across exactly the same 90 completed UTC
  dates for each developer, excluding today. Missing dates are unranked.
  Contributions may reflect account-visible GitHub data; share exports
  carefully. Contribution requests require the existing authenticated
  GraphQL workflow when applicable.

Requests run sequentially, fetching profiles and at most one additional
repository or contribution data source per participant. The existing caches
and rate-limit protection apply. Ordinary failures are isolated; a 429 stops
remaining requests. Cancel aborts the current run, and navigating away
cancels outstanding requests. No extra backend API, database migration, or
runtime dependency is needed.

The leaderboard sorts descending with competition ranks (1, 1, 3 for a tie)
and a deterministic username ordering within ties. A reported zero is
ranked; unavailable or incomplete data is not. CSV and PDF exports include
the selected metric, snapshot time, contribution date window when used, and
unranked entries. Counts are not a measure of developer ability, work quality,
or productivity. Only compare the selected cohort and documented metric.

Unit and browser regression tests cover validation, ties, incomplete data,
rate limits, cancellation, and the leaderboard export. The browser tests
use local API fixtures and do not call GitHub.

## Phase 28 — GitHub webhook event notifications

Webhook alerts supplement the existing repository monitor. They do not update
cached metrics, trigger GitHub API calls, or send email. The repository alert
inbox accepts push, opened/closed/reopened issue and pull request, and published
release events. Use **Refresh inbox** or enable the optional 30-second refresh
while the monitoring page is visible. A refresh failure pauses automatic refresh.

### Configure safely

The webhook endpoint is disabled by default. For a deployment with PostgreSQL:

1. Sign in to GitScope as the designated account and add the public repository
   to the watchlist. Set `GITSCOPE_MONITOR_OWNER_ID` to that account's numerical
   GitHub user ID. This is the same account as scheduled monitoring.
2. Supply a cryptographically random webhook secret of at least 32 UTF-8 bytes
   via `GITSCOPE_WEBHOOK_SECRET`. Keep it outside Git, logs, URLs and screenshots.
   Restart/recreate the backend with this environment variable.
3. For a publicly deployed **HTTPS** origin, open the public repository's
   Settings > Webhooks > Add webhook (repository administration is required).
   Set the payload URL to the origin followed by `/api/webhooks/github`, content
   type to `application/json`, secret to the exact deployment secret, and keep
   SSL verification enabled. Select only push, issues, pull requests and releases.
4. Check GitHub's recent deliveries and verify an actual event in the configured
   account's inbox. GitHub cannot deliver to a loopback-only Compose site.
   Do not expose the local database, Grafana or OAuth credentials to the internet.

For local Compose testing, set the same secret in PowerShell and run
`powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\Test-Webhook.ps1`.
It checks a real HMAC-signed ping (204) and a deliberately invalid signature (401)
without fabricating repository events. The endpoint rejects payloads larger than
256 KiB or encoded bodies. Large push deliveries may be rejected; use the
scheduled or manual check as a fallback. Other API body limits remain 16 KiB.

Signature verification uses the original body bytes and constant-time HMAC
comparison. Only explicitly public repositories with a matching watched numeric
repository ID are accepted; missing visibility, private/internal repositories,
and unsupported events are ignored. Successful deliveries return 204 whether
accepted, ignored or duplicate. The single designated owner is determined
server-side, never by payload sender or session identity. No raw payload,
commit messages, issue text, actors, or secret is saved.

PostgreSQL automatically creates the receipt table on startup. Receipt and alert
insertion are atomic and use the existing owner lock. Delivery IDs and SHA-256
body digests prevent repeats within the most recent 2,000 accepted receipts per
owner (including after restart); older evicted deliveries can be accepted again.
The normal 200-alert retention limit remains unchanged. The endpoint is subject
to independent application request budgets and the existing Nginx rate limit.
Database errors are retryable failures; inspect GitHub's delivery log and
redeliver failed requests after resolving the problem. A slow database may cause
GitHub delivery timeouts. Delivery metrics expose only bounded outcome labels.

Official GitHub guidance:
- https://docs.github.com/en/webhooks/using-webhooks/validating-webhook-deliveries
- https://docs.github.com/en/webhooks/using-webhooks/best-practices-for-using-webhooks

## Phase 29 — Installable progressive web app

GitScope includes a web app manifest, application icons (including a maskable
icon), an installation control in **Settings**, and a public offline fallback.
The browser may offer installation in its toolbar or menu. Availability varies
by device and browser; on iOS, use Share > Add to Home Screen where supported.
A browser may not show an in-app prompt even if menu-based installation works.

PWA support is enabled only for the production frontend build served over HTTPS
or a browser-trusted local origin such as `http://127.0.0.1:5174/`. The Vite
development server does not register the service worker. Docker Compose and the
single production image both include the manifest, icon files and worker.

### Offline behavior and privacy

- After the first successful online load, Settings shows the offline fallback
  as ready. If a root navigation fails because of a connection error, the
  service worker displays a self-contained recovery page. Reconnect and select
  **Try again** to reopen GitScope. An already-open dashboard displays an
  offline status when the browser reports that its network connection is lost.
- Only the public `/offline.html` document is cached by the service worker.
  The dashboard HTML, JavaScript, GitHub API responses, OAuth routes, account
  data, and mutations are not cached or replayed. Existing browser-local
  bookmarks and recent searches retain their existing behavior.
- This is intentionally not an offline analytics database. First-time offline
  visits cannot install the fallback, and live metrics, login and saved account
  items need a connection. HTTP error responses are not replaced by the offline
  page. Navigations with query parameters (including OAuth return status) are
  left to the network.
- Service-worker updates check the network; when changing the offline document,
  increment the cache version in `public/sw.js`. Old GitScope offline caches
  are cleaned up on activation. Close older app tabs/windows to allow waiting
  worker updates to activate.

### Verification

Build the frontend, run unit tests, and run the existing Playwright suite
(`npm run test:e2e`). The PWA tests validate offline navigation, recovery,
the cache contents, and the installation prompt UI with a simulated prompt.
For local Docker static-resource verification, run
`powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\Test-Pwa.ps1`.
For manual verification, open the Docker frontend online, visit Settings,
then use the browser's developer tools to toggle offline mode and reload.
A real installation prompt and installed-app behavior depend on the browser.

## Phase 30 — Internationalization (English and Bangla)

Open **Settings > Interface language** to switch between English and বাংলা.
The choice is applied immediately without refreshing, and is saved in browser
local storage under `gitscope-language`. Invalid or unavailable stored values
fall back to English. Blocked storage does not prevent switching during the
current session. The page language and title follow the selection.

The first translation pass covers dashboard navigation and headings, search
validation, profile information and summary cards, the contribution calendar,
repository browsing and filters, language charts and timeline labels, saved
profiles, theme controls, account/PWA settings, loading states, and common
report-export controls. Displayed counts and supported dates use `en-US` or
`bn-BD` formatting. UTC calendar dates retain UTC semantics. Bengali glyphs
are rendered using the locally bundled Noto Sans Bengali Variable font
(OFL license in `frontend/public/licenses/noto-sans-bengali.txt`).

This is an incremental localization, not a full translation of every feature.
Advanced analytics panels, backend error messages, GitHub content, generated
report/portfolio contents, the web app manifest and the static offline recovery
page may remain in English. GitHub handles, repository names, source data,
API routes, filter values, and export schemas are unchanged. No user content is
sent to any translation service and no database changes are needed.

### Maintain the translations

- `frontend/src/i18n/messages.ts` is a typed English-source/Bangla dictionary.
  Add a message key and its translation together, preserving named placeholders.
- `useLocale()` exposes `t`, `number`, `date` and the selected language.
  Translate presentation strings, not internal enum keys or API data.
- Use named placeholders for interpolated values. React renders substituted
  values as text. Keep report formatting separate from visible UI formatting.
- Unit tests validate dictionary placeholders, storage fallback and locale
  formatting. Browser tests exercise language switching, persistence,
  localized search and filters, and mobile navigation.

To verify locally, run `npm.cmd ci --include=dev`, `npm.cmd run lint`,
`npm.cmd run test:coverage`, `npm.cmd run build`, and the Playwright browser
tests from the frontend directory. A frontend image rebuild is sufficient
for the Docker Compose installation.

## Phase 31 — Customizable Overview Dashboard

Select **Customize dashboard** on the Overview page to show, hide, or move
five independent widgets: profile statistics, contribution activity,
repository totals, top languages, and repository list. The profile identity
card stays visible. Select **Restore defaults** to recover the original
widget order and visibility, including when every widget is hidden.

The layout is shared across searched developers and persists in this
browser's local storage under `gitscope-overview-layout`. Preferences are
validated against the versioned widget list; malformed values revert to
defaults. Blocked storage allows session-only customization. Preferences are
not synchronized to a GitScope account or another browser.

Visible repository widgets share one repository-loading hook. Hiding all
repository widgets avoids starting repository requests from Overview;
hiding contributions unmounts their analytics component. Requests already
sent to GitHub cannot be undone, and showing a widget again may request fresh
data. Dedicated analytics pages and report contents remain unchanged.

Controls support keyboard navigation and announce position changes. All new
labels are available in English and Bangla. Unit tests cover layout validation,
storage, ordering and visibility; Playwright tests cover browser persistence,
reset, request suppression, shared repository loading and mobile localization.
No new dependencies or database changes are required.

## Phase 32 — Repository Detail and Deep-Dive Analytics

Choose **Analyze** on a repository in Overview, Repositories, or an
organization's repository list. The detail dialog shows stars and forks
received, competition ranks (ties share a position), share of the loaded
total, loaded repository averages, creation/update/push dates, issues
availability and reported open issues plus pull requests. The existing
maintenance heuristic and suggested reviews are reused. Close with the
close button or Escape; the list's filters and pagination are retained.

Rank and share use the entire loaded public repository set, not the filtered
list or the whole of GitHub. Forks and archived projects are included; the
panel flags truncated sets. Invalid or unknown counts are excluded from
rankings; zero totals have no percentage share. Missing metadata is shown
as unavailable, not as a zero. Maintenance signals are metadata heuristics,
not code-quality judgments; dates are displayed in UTC.

The individual CSV and PDF reports use the existing safe export helpers and
contain only the selected repository plus aggregate context. Reports remain
in English. The dialog supports English/Bangla, keyboard controls and
responsive layouts. It performs no additional API calls: data has the
freshness of the loaded repository response, and it does not show individual
commits, release history, code-level metrics or language byte breakdowns.
No backend changes, database migrations or dependencies are required.

Run the frontend lint, coverage, build and Playwright suites. Tests cover
ties, zero totals, unknown values, export scope and keyboard interaction.

## Phase 33 — Repository Commit History and Activity Timeline

Open a repository's **Analyze** dialog, then select **Load commit history**.
This opt-in action loads up to 50 commits reachable from the default branch,
grouped by their reported commit date in UTC. Search by headline, linked
GitHub author login or SHA. Individual SHA links open GitHub. CSV and PDF
export the entire loaded sample, not just matching rows. The previous
repository detail report remains separate.

The endpoint is `GET /api/v1/github/repositories/{owner}/{repository}/commits`.
It requires a signed-in GitHub account or an authenticated local backend
because it uses the GitHub GraphQL API. The backend validates identifiers,
uses a fixed parameterized GraphQL query, checks identity and PUBLIC
visibility in the same response, and rejects partial or malformed results.
Private/internal repository histories are not returned or cached. Successful
responses are cached for five minutes per credential namespace and repository
(up to 100 entries); as with other cached public metadata, results can remain
stale until expiration. Existing GitHub cooldown and request-budget handling
apply. No email or unlinked author name is requested. Only linked GitHub
logins, SHA, commit dates and bounded headlines are returned.

The timeline is a bounded default-branch snapshot, not an exhaustive history
of all branches or a count of an individual developer's contributions.
Truncated history is clearly marked; an empty repository has no default
branch. Errors are shown independently of the other repository analytics.
No new dependencies or database migrations are required.

Verify backend tests with the Maven wrapper and frontend lint, unit coverage,
production build and Playwright suite. A signed-in live request and Docker
smoke test complete local verification.

## Phase 34 — Repository Release and Version Analytics

Open a public repository's **Analyze** dialog and select **Load releases**.
The panel shows GitHub release tags and names, publication dates, regular
and prerelease counts, asset counts, most recently published release and
latest regular release in the loaded sample. It calculates the median
absolute elapsed time between consecutive loaded publications and groups
observed releases into UTC months. Search by tag/name and filter by GitHub
prerelease status. Each tag links to its release on GitHub. CSV/PDF exports
contain all loaded published releases, independent of the current filter.

The endpoint is `GET /api/v1/github/repositories/{owner}/{repository}/releases`.
It requires GitHub sign-in or an authenticated local backend. The query uses
GitHub's documented GraphQL ReleaseConnection and ReleaseOrder fields
(https://docs.github.com/en/graphql/reference/releases). The first 30 release
records are requested by decreasing creation time, then drafts are discarded
and the frontend sorts by publication date. This is a bounded snapshot, not
the full release history or a semantic-version ranking. Older records may
exist, and if drafts occupy slots the sample can contain fewer than 30
published releases. A regular release means GitHub's prerelease flag is
false, not a guarantee of stability. Asset counts are not download counts
and exclude generated source archives.

The backend validates repository identity, explicitly public visibility and
release metadata; draft content is not returned. A 100-entry, five-minute
per-credential/repository cache and existing GraphQL rate-limit guard avoid
unnecessary upstream calls. Errors are isolated to the release panel.
There are no additional dependencies or database migrations. Verify the
Maven suite, frontend lint/coverage/build, Playwright tests, then sign in
and load real releases in Docker. For an empty repository release list,
the panel displays no publications rather than inventing versions.

## Phase 35 — Repository Issue and Pull Request Analytics

In the repository's **Analyze** dialog choose **Load issue and PR analytics**.
This opt-in panel reports GitHub's repository-wide open/closed issue counts,
open pull requests, closed unmerged pull requests and merged pull requests.
The merged share uses merged / (merged + closed unmerged); it excludes open
PRs and is not a quality score. Zero resolved pull requests produce an
unavailable share rather than a fabricated percentage.

The recent-item sample contains up to 20 issues and 20 pull requests by
creation time, including their reported states, titles, numbers, creation
dates and applicable close/merge dates. Draft PRs are marked. Filters combine
type, state and title/number search. Each item links to GitHub. Median issue
closing and PR merging durations use only sampled closed issues and merged
PRs with usable timestamps, in elapsed days from creation. Reopened work
may differ from these elapsed-time measures. Missing finishing dates are
not imputed. CSV/PDF export includes all loaded items and the repository
count context, independent of the active filters. Dates are displayed in UTC.

The authenticated endpoint is
`GET /api/v1/github/repositories/{owner}/{repository}/work`.
A fixed parameterized GitHub GraphQL query uses the documented issue and
pull request connections (https://docs.github.com/en/graphql/reference/repos).
Identity and explicit public visibility are checked in the response before
mapping. No issue bodies, comments or contributor emails are requested.
Malformed or partial responses are rejected and not cached. The bounded
100-entry five-minute per-credential cache, upstream cooldown guard and
existing application request budget protect request volume. Repository counts
and the independently truncated recent samples are distinguished in the UI.
No new dependencies or database migrations are required.

Verify Maven, frontend lint/coverage/build and Playwright tests, then use a
signed-in live request through Docker. A repository with no issues or pull
requests displays zero reported counts and an empty list.

### Repository contributor analytics

In a public repository's **Analyze** dialog, sign in and select **Load
contributor analytics**. Contributor rankings and the **Commit timeline**
share the existing authenticated commit-history request and its cooldown.
Switching between loaded views does not contact GitHub again.

Rankings cover at most 50 loaded default-branch commits, not all branches or
all-time contributions. Linked author accounts are grouped case-insensitively;
equal commit counts share competition rank, with alphabetical ordering for
ties. Unlinked commits are counted separately and are not inferred to belong
to a single person. Co-authors and committers are not inferred. Each account's
commit share uses all loaded commits as its denominator, including unlinked
commits. Top-three share sums the first three ranked linked accounts, or
fewer if there are fewer accounts. Linked coverage describes the sample,
not the repository's entire history. Active days and first/latest dates use
the recorded commit times in UTC, not hours worked or measures of quality.

Search by account and sort by count, most recent activity or login without
changing ranks or denominators. CSV/PDF reports export the whole loaded
sample's rankings and unlinked count regardless of filters. Empty samples
show unavailable percentages rather than invented results. No new backend
endpoint, dependency, or database migration is required.

Verify frontend lint, coverage, production bundle and Playwright tests.
With Docker running, load contributor analytics in a signed-in session,
switch between views, and check filters and both report formats.

### Repository language composition

Open a public repository's **Analyze** dialog and choose **Load language
composition** in an authenticated GitHub session. The panel makes an
on-demand request to `GET /api/v1/github/repositories/{owner}/{repository}/languages`.
A fixed GitHub GraphQL query retrieves total classified bytes, language count
and up to 100 language edges in descending byte size. See GitHub's official
schema: https://docs.github.com/en/graphql/reference/repos (LanguageConnection,
LanguageEdge, LanguageOrder). These are language-classified bytes, not line
counts, total disk usage, commit counts, code quality or developer effort.

The displayed shares use the reported total classified bytes, not the
filtered or loaded subtotal. If more than 100 languages exist, the unlisted
count and byte remainder are shown separately. Empty repositories report no
classified bytes and no fabricated percentage. Search and sort change only
the visible rows; CSV/PDF exports contain every loaded language and the
unlisted aggregate, along with the scope and capture date. The English/Bangla
panel honors the existing request cooldown and cancels requests on close.

The backend requires authentication and checks the returned repository
identity and explicit public visibility. It rejects inconsistent totals,
duplicate names and partial GraphQL errors without caching them. A bounded
100-entry, five-minute per-credential cache is monitored as
`github.repository.languages`. There are no new dependencies or migrations.

Verify Maven and frontend lint/coverage/build, then run the Playwright suite.
With Docker running, sign in, open a repository, load its languages, and
compare bytes with GitHub's language breakdown; check filtering and exports.

### Repository license and project metadata

Open a public repository's **Analyze** dialog and choose **Load project
metadata** after signing in. The on-demand authenticated endpoint is
`GET /api/v1/github/repositories/{owner}/{repository}/metadata`. A fixed
parameterized GitHub GraphQL query retrieves reported license name, SPDX ID
and pseudo-license status, default branch, homepage, empty/template flags,
issues, pull requests, wiki and Discussions settings, and the first 20
repository topics. See https://docs.github.com/en/graphql/reference/repos
and https://docs.github.com/en/graphql/reference/licenses.

Missing license data is distinguished from unclassified metadata and GitHub
license identification. Empty SPDX identifiers are represented as missing.
Neither license identification nor the absence of metadata establishes reuse
rights. Consult the repository's actual license and applicable terms. Feature
flags indicate reported settings, not security, documentation quality or
contributor readiness. The homepage is owner-provided plain text; GitScope
does not fetch or navigate to it automatically.

Topic search changes only the visible list. Reports include the complete
loaded set, reported count and truncation indicator. CSV/PDF reports include
license metadata, branch, homepage and feature settings. The panel is
available in English and Bangla, respects rate-limit cooldown and aborts
requests when closed. A five-minute, 100-entry per-credential cache
(`github.repository.metadata`) is registered with existing cache metrics.
Non-public, mismatched, malformed and partial GraphQL responses are rejected
without caching them. No new dependencies or migrations are needed.

Verify Maven, frontend lint/coverage/build and Playwright. With Docker
running, load metadata in a signed-in session, test topic search and reports,
and compare the reported settings with the public GitHub repository.
