# GitScope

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
- [ ] GitHub authentication
- [ ] PostgreSQL integration
- [ ] Exportable reports
- [ ] CI/CD automation
- [ ] Production deployment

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
the current session and show a warning. Bookmarks do not yet sync between devices
or accounts. Clearing browser site data removes persistent bookmarks.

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
are isolated per OAuth login. Bookmarks and search history remain browser-local.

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
