# Local signed ping only. Never inserts fabricated repository alerts or calls GitHub.
$ErrorActionPreference = "Stop"
if (-not $env:GITSCOPE_WEBHOOK_SECRET -or [Text.Encoding]::UTF8.GetByteCount($env:GITSCOPE_WEBHOOK_SECRET) -lt 32) {
    throw "Set the same webhook secret used by the running backend."
}
$Uri = "http://127.0.0.1:5174/api/webhooks/github"
$Body = [Text.Encoding]::UTF8.GetBytes('{"zen":"GitScope local signed ping"}')
$Hmac = New-Object System.Security.Cryptography.HMACSHA256
try {
    $Hmac.Key = [Text.Encoding]::UTF8.GetBytes($env:GITSCOPE_WEBHOOK_SECRET)
    $Signature = "sha256=" + ([BitConverter]::ToString($Hmac.ComputeHash($Body)).Replace("-", "").ToLowerInvariant())
} finally {
    $Hmac.Dispose()
}
$Headers = @{
    "X-GitHub-Delivery" = [Guid]::NewGuid().ToString()
    "X-GitHub-Event" = "ping"
    "X-Hub-Signature-256" = $Signature
}
$Result = Invoke-WebRequest -UseBasicParsing -Uri $Uri -Method Post -ContentType "application/json" -Headers $Headers -Body $Body -MaximumRedirection 0
if ($Result.StatusCode -ne 204) { throw "Signed ping did not return HTTP 204." }
Write-Host "Valid signature: HTTP 204"
$Headers["X-Hub-Signature-256"] = "sha256=" + ("0" * 64)
try {
    Invoke-WebRequest -UseBasicParsing -Uri $Uri -Method Post -ContentType "application/json" -Headers $Headers -Body $Body -MaximumRedirection 0 | Out-Null
    throw "Invalid signature was unexpectedly accepted."
} catch {
    if (-not $_.Exception.Response -or [int]$_.Exception.Response.StatusCode -ne 401) { throw }
    Write-Host "Invalid signature: HTTP 401"
}
Write-Host "GitScope webhook smoke tests passed."
