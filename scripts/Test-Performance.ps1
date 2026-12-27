# Bounded, read-only local benchmark. No GitHub API traffic or authenticated requests.
param(
    [ValidateRange(4,28)][int]$Requests = 24,
    [ValidateRange(1,8)][int]$Concurrency = 4,
    [ValidateRange(100,10000)][int]$MaxP95Ms = 2500
)
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Net.Http
Push-Location (Join-Path $PSScriptRoot "..")
$Handler = [System.Net.Http.HttpClientHandler]::new()
$Handler.UseCookies = $false
$Handler.UseProxy = $false
$Handler.AllowAutoRedirect = $false
if ($Handler.PSObject.Properties["MaxConnectionsPerServer"]) { $Handler.MaxConnectionsPerServer = $Concurrency }
$Client = [System.Net.Http.HttpClient]::new($Handler)
$Client.Timeout = [TimeSpan]::FromSeconds(10)
$PreviousConnectionLimit = [System.Net.ServicePointManager]::DefaultConnectionLimit
[System.Net.ServicePointManager]::DefaultConnectionLimit = [Math]::Max($Concurrency, $PreviousConnectionLimit)
function Get-Percentile([double[]]$Values, [double]$Percentile) {
    $Sorted = @($Values | Sort-Object)
    $Index = [Math]::Max(0, [int][Math]::Ceiling($Sorted.Count * $Percentile) - 1)
    return [Math]::Round($Sorted[$Index], 1)
}
function Measure-Endpoint([string]$Path) {
    $Url = "http://127.0.0.1:5174" + $Path
    # Exclude warm-up and let the edge's burst allowance recover before measuring.
    for ($i = 0; $i -lt 2; $i++) {
        $Warm = $Client.GetAsync($Url).GetAwaiter().GetResult()
        try { if ([int]$Warm.StatusCode -ne 200) { throw "Warm-up failed for $Path (HTTP $([int]$Warm.StatusCode))." } }
        finally { $Warm.Dispose() }
    }
    Start-Sleep -Seconds 4
    $Pending = [System.Collections.Generic.List[object]]::new()
    $Times = [System.Collections.Generic.List[double]]::new()
    $Codes = @{}
    $Started = 0
    $BatchWatch = [System.Diagnostics.Stopwatch]::StartNew()
    while ($Started -lt $Requests -or $Pending.Count -gt 0) {
        while ($Started -lt $Requests -and $Pending.Count -lt $Concurrency) {
            $Watch = [System.Diagnostics.Stopwatch]::StartNew()
            $Task = $Client.GetAsync($Url)
            $Pending.Add([PSCustomObject]@{ Task = $Task; Watch = $Watch })
            $Started++
        }
        [System.Threading.Tasks.Task[]]$Tasks = @($Pending | ForEach-Object { $_.Task })
        $Done = [System.Threading.Tasks.Task]::WaitAny($Tasks)
        $Item = $Pending[$Done]
        $Response = $null
        $Code = 0
        try {
            $Response = $Item.Task.GetAwaiter().GetResult()
            $Code = [int]$Response.StatusCode
        } catch {
            # Count timeouts/transport failures without printing response bodies or credentials.
            $Code = 0
        } finally {
            $Item.Watch.Stop()
            $Times.Add($Item.Watch.Elapsed.TotalMilliseconds)
            if ($Response) { $Response.Dispose() }
            $Pending.RemoveAt($Done)
        }
        $Key = [string]$Code
        if (-not $Codes.ContainsKey($Key)) { $Codes[$Key] = 0 }
        $Codes[$Key]++
    }
    $BatchWatch.Stop()
    $Success = if ($Codes.ContainsKey("200")) { $Codes["200"] } else { 0 }
    return [PSCustomObject]@{
        Endpoint = $Path
        Requests = $Requests
        Concurrency = [Math]::Min($Concurrency, $Requests)
        Success = $Success
        Failed = $Requests - $Success
        P50Ms = Get-Percentile ($Times.ToArray()) 0.5
        P95Ms = Get-Percentile ($Times.ToArray()) 0.95
        P99Ms = Get-Percentile ($Times.ToArray()) 0.99
        RequestsPerSecond = [Math]::Round($Requests / [Math]::Max(0.001, $BatchWatch.Elapsed.TotalSeconds), 1)
        StatusCounts = $Codes
    }
}
try {
    # Confirm the production frontend is actually serving compressed fingerprinted JavaScript.
    $Html = $Client.GetStringAsync("http://127.0.0.1:5174/").GetAwaiter().GetResult()
    $Asset = [regex]::Match($Html, 'src="(/assets/[^"]+\.js)"')
    if (-not $Asset.Success) { throw "Production JavaScript bundle not found." }
    $AssetRequest = [System.Net.Http.HttpRequestMessage]::new([System.Net.Http.HttpMethod]::Get, ("http://127.0.0.1:5174" + $Asset.Groups[1].Value))
    [void]$AssetRequest.Headers.TryAddWithoutValidation("Accept-Encoding", "gzip")
    $AssetResponse = $null
    try {
        $AssetResponse = $Client.SendAsync($AssetRequest).GetAwaiter().GetResult()
        if ([int]$AssetResponse.StatusCode -ne 200 -or $AssetResponse.Content.Headers.ContentEncoding -notcontains "gzip") { throw "Public asset gzip compression check failed." }
    } finally {
        if ($AssetResponse) { $AssetResponse.Dispose() }
        $AssetRequest.Dispose()
    }
    Write-Host "Public JavaScript compression verified."
    $Results = @(
        Measure-Endpoint "/actuator/health"
        Measure-Endpoint "/api/auth/session"
    )
    $Results | Format-Table Endpoint,Requests,Concurrency,Success,Failed,P50Ms,P95Ms,P99Ms,RequestsPerSecond -AutoSize
    $ReportDir = Join-Path (Get-Location) "performance-results"
    New-Item -ItemType Directory -Force -Path $ReportDir | Out-Null
    $Report = [PSCustomObject]@{ TimestampUtc = [DateTime]::UtcNow.ToString("o"); MaxP95Ms = $MaxP95Ms; Results = $Results }
    $Report | ConvertTo-Json -Depth 6 | Set-Content -Encoding UTF8 (Join-Path $ReportDir "load-test.json")
    foreach ($Result in $Results) {
        if ($Result.Failed -ne 0 -or $Result.P95Ms -gt $MaxP95Ms) { throw "Performance threshold failed for $($Result.Endpoint). See performance-results/load-test.json." }
    }
    Write-Host "GitScope performance smoke tests passed." -ForegroundColor Green
} finally {
    $Client.Dispose()
    [System.Net.ServicePointManager]::DefaultConnectionLimit = $PreviousConnectionLimit
    Pop-Location
}
