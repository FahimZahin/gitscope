# Read-only smoke checks through the real Nginx/backend stack.
# No OAuth credentials, GitHub API calls, or database writes are required.
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Net.Http
$Client = New-Object System.Net.Http.HttpClient
$Client.Timeout = [TimeSpan]::FromSeconds(10)
$Base = "http://127.0.0.1:5174"
try {
    $Contracts = @(
        @{ Path = "/api/saved-profiles"; Status = 401 },
        @{ Path = "/api/analytics-history/octocat"; Status = 401 },
        @{ Path = "/api/repository-monitor"; Status = 401 },
        @{ Path = "/api/v1/github/users/invalid_name"; Status = 400 }
    )
    foreach ($Contract in $Contracts) {
        $Response = $Client.GetAsync($Base + $Contract.Path).GetAwaiter().GetResult()
        try {
            $Status = [int]$Response.StatusCode
            if ($Status -ne $Contract.Status) { throw "$($Contract.Path): expected HTTP $($Contract.Status), got $Status." }
            if ($Response.Content.Headers.ContentType.MediaType -ne "application/json") { throw "$($Contract.Path): expected JSON error response." }
            $Body = $Response.Content.ReadAsStringAsync().GetAwaiter().GetResult() | ConvertFrom-Json
            if ($Body.status -ne $Status -or $Body.message -isnot [string] -or [string]::IsNullOrWhiteSpace($Body.message)) { throw "$($Contract.Path): invalid error contract." }
            $Timestamp = [DateTimeOffset]::MinValue
            if (-not [DateTimeOffset]::TryParse([string]$Body.timestamp, [ref]$Timestamp)) { throw "$($Contract.Path): invalid timestamp." }
            if (-not $Response.Headers.CacheControl -or -not $Response.Headers.CacheControl.NoStore) { throw "$($Contract.Path): missing no-store protection." }
            Write-Host "$($Contract.Path): HTTP $Status, JSON contract verified."
        } finally {
            $Response.Dispose()
        }
    }
    Write-Host "GitScope API contract smoke tests passed." -ForegroundColor Green
} finally {
    $Client.Dispose()
}
