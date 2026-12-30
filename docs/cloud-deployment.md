# Phase 25: public deployment runbook

The local Compose stack is not exposed to the Internet. Deploy the existing
single-origin production Docker image on a separate Render web service with
external PostgreSQL over verified TLS. The repository contains no production
secrets, provisioned resources, domain names, or deployment credentials.

## 1. Prepare the deployment

- Apply the Phase 25 patch, run the tests, push main, and verify GitHub Actions.
- Decide whether to use the assigned Render address or a custom domain you
  already own. Free compute is for a demonstration, not an availability SLA;
  check the current plan, resource limits, cold starts and provider costs before
  creating anything. The Blueprint selects the free web service explicitly.
- Create a dedicated PostgreSQL database and role in Neon (or a compatible
  provider with a certificate trusted by the JVM). Pick a region close to
  the service. Select the **direct connection**, not the pooling endpoint.
  Keep database credentials only in the hosting dashboard. Do not reuse or
  migrate your local PostgreSQL volume or password.
- The role needs to create and use GitScope's tables. The entrypoint verifies
  the TLS certificate and hostname. Do not weaken JDBC TLS validation. Review
  provider backups, retention, usage limits, and spending controls.

## 2. Obtain the actual public origin

If using a custom domain you own, choose its exact HTTPS origin before
creating the service. If using Render's assigned subdomain, open the Render
dashboard, create a **Web Service** from the repository and record the actual
assigned HTTPS URL. Configure the service with runtime Docker, branch main,
root build context, Dockerfile `./Dockerfile.production`, health path
`/actuator/health`, and disable automatic deployments. Choose the free plan if
available and suitable. If an initial deployment starts before secrets exist,
the entrypoint deliberately exits; finish configuration before redeploying.
Do not enter another person's hostname or use dummy OAuth credentials.

Alternatively, once your intended HTTPS origin is known, create a Render
Blueprint from this repository using the root render.yaml. Review the service
plan and supply the requested values at creation. Do not create both a manual
service and a separate Blueprint service for the same deployment. Existing
services may need new secret variables added manually in the dashboard.

## 3. Configure a dedicated OAuth application

Visit https://github.com/settings/developers and create a separate OAuth App.
Set its homepage to the chosen HTTPS origin and its authorization callback to
that origin plus `/api/auth/github/callback`. Generate its client secret.
Use the actual assigned or verified custom domain, never a guessed hostname,
and never reuse the existing localhost OAuth application.

In the Render service Environment tab set:

| Key | Value |
| --- | --- |
| PORT | 10000 |
| GITSCOPE_DATABASE_HOST | Direct database hostname only (no scheme or path) |
| GITSCOPE_DATABASE_PORT | 5432, unless your provider specifies another port |
| GITSCOPE_DATABASE_NAME | Dedicated cloud database name |
| GITSCOPE_DATABASE_USER | Dedicated database role |
| GITSCOPE_DATABASE_PASSWORD | Role password (secret) |
| GITSCOPE_GITHUB_CLIENT_ID | Production OAuth App client ID |
| GITSCOPE_GITHUB_CLIENT_SECRET | Production OAuth App secret |
| GITSCOPE_GITHUB_CALLBACK_URL | Exact HTTPS origin + /api/auth/github/callback |

The production image must receive these at runtime, not via Docker build args
or repository files. The Blueprint uses secret prompts for variable values;
it does not define a database or automatically activate paid services. The
entrypoint intentionally refuses incomplete configuration and discards any
developer CLI token. Keep optional AI credentials unset for the public demo.

## 4. Custom domain (optional)

In the service settings, add the exact custom domain (for example,
app.your-domain.example). At your domain registrar, create the DNS records
Render supplies. For a subdomain this is usually a CNAME to the assigned
onrender.com service hostname. Do not guess record values. Verify the DNS
record in Render, wait until the TLS certificate is active, and use the same
canonical HTTPS origin for the GitHub OAuth App and service callback variable.
When switching from the default domain, update both before inviting users;
existing browser sessions will need to sign in again. After the custom domain
works, optionally disable the default subdomain in Render settings so users
cannot start OAuth on a different origin.

## 5. Deploy and verify

With CI green, manually deploy the verified commit. Wait for the health check
to succeed; a cold service may take a minute or more. From Windows PowerShell
at the repository root, run the following (Node 24 required):

```powershell
$Origin = Read-Host "Enter the actual HTTPS deployment origin"
node deploy/check-public.mjs $Origin
if ($LASTEXITCODE -ne 0) { throw "Deployment smoke tests failed." }
```

The checker makes seven bounded requests, checks HTTP-to-HTTPS redirection,
the real HTML and JS asset, security headers, application health, anonymous
session configuration, access control, the GitHub authorization redirect,
callback, PKCE and cookie attributes. It never follows the OAuth redirect,
sends credentials, uses GitHub API quota, or writes account data. It does not
prove database connectivity after startup or complete OAuth.

Manually sign in via GitHub, load a public profile, save a test bookmark,
capture a history entry, use the portfolio download, sign out, and deploy
again. Sign back in and confirm the bookmark/history persisted. Delete your
test data if desired. Confirm no OAuth query parameters or secrets appear in
application/ingress logs. The existing application health check does not
continuously probe the database; consider database monitoring and backups
for a paid production deployment.

## 6. Operations and rollback

Keep one web instance because OAuth state and browser sessions are held in
memory. Deploys and service sleep invalidate sessions. The app deliberately
does not trust forwarded client IP headers, so application throttling can
be shared behind a reverse proxy. Do not increase rate limits blindly;
review provider edge controls and traffic capacity before public promotion.
Use authenticated GitHub sessions for normal analytics rather than a shared
personal access token. Do not run regular synthetic traffic just to defeat
a free plan's idle policy.

For a bad release, stop further deployments and use the Render dashboard to
redeploy/rollback to the last verified commit or compatible release. Database
schema changes require separate backup and compatibility review; reverting the
image does not roll back the database. Never delete the local or cloud data
volume to resolve a deployment failure.

## Provider references

- https://render.com/docs/blueprint-spec
- https://render.com/docs/free
- https://render.com/docs/custom-domains
- https://render.com/docs/tls
- https://neon.com/docs/connect/connect-securely
