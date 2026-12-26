# Run with the same environment variables used to start Compose.
$ErrorActionPreference = "Stop"
Push-Location (Join-Path $PSScriptRoot "..")
try {
    docker compose ps
    if ($LASTEXITCODE -ne 0) { throw "Unable to inspect Compose services." }
    foreach ($Service in @("db", "backend", "frontend")) {
        $Id = docker compose ps -q $Service
        if ($LASTEXITCODE -ne 0 -or -not $Id) { throw "$Service is not running." }
        $State = docker inspect --format '{{.State.Health.Status}}' $Id
        if ($LASTEXITCODE -ne 0 -or $State -ne "healthy") { throw "$Service is not healthy." }
    }
    $Base = "http://127.0.0.1:5174"
    $Page = Invoke-WebRequest -UseBasicParsing "$Base/"
    if ($Page.StatusCode -ne 200 -or $Page.Content -notmatch '<div id="root">') { throw "Frontend HTML did not load." }
    $Health = Invoke-RestMethod "$Base/actuator/health"
    if ($Health.status -ne "UP") { throw "Backend health check failed through Nginx." }
    $Session = Invoke-RestMethod "$Base/api/auth/session"
    if (-not $Session.databaseEnabled -or $Session.authenticated) { throw "Unexpected database or fresh session status." }
    $Private = Invoke-WebRequest -UseBasicParsing "$Base/api/auth/session"
    if ($Private.Headers["Cache-Control"] -notmatch "no-store") { throw "API cache protection is missing." }
    if ($env:GITSCOPE_GITHUB_CLIENT_ID -and $env:GITSCOPE_GITHUB_CLIENT_SECRET -and -not $Session.configured) { throw "OAuth is not configured in the container." }
    Write-Host "GitScope Docker smoke tests passed." -ForegroundColor Green
} finally {
    Pop-Location
}
