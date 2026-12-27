# Only exercises local endpoints; no GitHub requests or account writes.
$ErrorActionPreference = "Stop"
Push-Location (Join-Path $PSScriptRoot "..")
try {
    $Base = "http://127.0.0.1:5174"
    $Page = Invoke-WebRequest -UseBasicParsing -TimeoutSec 10 "$Base/"
    foreach ($Header in @("Content-Security-Policy", "X-Frame-Options", "X-Content-Type-Options", "Permissions-Policy", "Referrer-Policy")) {
        if (-not $Page.Headers[$Header]) { throw "Missing browser security header: $Header" }
    }
    if ($Page.Headers["Content-Security-Policy"] -notmatch "frame-ancestors 'none'" -or $Page.Headers["X-Frame-Options"] -ne "DENY") { throw "Frame protection is missing." }
    $Status = 0
    try {
        $Status = (Invoke-WebRequest -UseBasicParsing -TimeoutSec 10 -Method Put -ContentType "application/json" -Body ("x" * 16385) "$Base/api/saved-profiles/octocat").StatusCode
    } catch {
        if (-not $_.Exception.Response) { throw }
        $Status = [int]$_.Exception.Response.StatusCode
    }
    if ($Status -ne 413) { throw "Expected request body limit HTTP 413; got $Status." }
    # One curl invocation, loopback inside backend, to avoid edge throttling and external calls.
    # Missing OAuth state/code fails immediately without creating a session or contacting GitHub.
    $Urls = 1..22 | ForEach-Object { "http://127.0.0.1:8082/api/auth/github/callback" }
    $Replies = docker compose exec -T backend curl --silent --show-error --include --max-time 5 @Urls
    if ($LASTEXITCODE -ne 0) { throw "Backend security probe failed." }
    $ReplyText = $Replies -join "`n"
    if ($ReplyText -notmatch "HTTP/1\.[01] 429" -or $ReplyText -notmatch "(?im)^X-GitScope-Rate-Limit: application" -or $ReplyText -notmatch "(?im)^Retry-After: [1-9][0-9]*") {
        throw "Expected application throttling and Retry-After headers."
    }
    $Health = Invoke-RestMethod -TimeoutSec 10 "$Base/actuator/health"
    if ($Health.status -ne "UP") { throw "Health endpoint unavailable after rate-limit probe." }
    Write-Host "GitScope security smoke tests passed." -ForegroundColor Green
} finally {
    Pop-Location
}
