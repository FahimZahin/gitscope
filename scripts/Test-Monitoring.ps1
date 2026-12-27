# Execute in the same PowerShell session as the monitoring Compose stack.
$ErrorActionPreference = "Stop"
Push-Location (Join-Path $PSScriptRoot "..")
try {
    $Compose = @("-f", "compose.yaml", "-f", "compose.monitoring.yaml")
    docker compose @Compose ps
    if ($LASTEXITCODE -ne 0) { throw "Cannot inspect monitoring services." }
    docker compose @Compose exec -T prometheus promtool check config /etc/prometheus/prometheus.yml
    if ($LASTEXITCODE -ne 0) { throw "Prometheus configuration check failed." }
    $Metrics = docker compose @Compose exec -T backend curl -fsS http://127.0.0.1:8082/actuator/prometheus
    if ($LASTEXITCODE -ne 0 -or ($Metrics -join "`n") -notmatch "jvm_memory_used_bytes" -or ($Metrics -join "`n") -notmatch "cache_gets_total") { throw "Internal JVM or cache metrics are missing." }
    $Status = 0
    try {
        $Status = (Invoke-WebRequest -UseBasicParsing -TimeoutSec 10 "http://127.0.0.1:5174/actuator/prometheus").StatusCode
    } catch {
        if (-not $_.Exception.Response) { throw }
        $Status = [int]$_.Exception.Response.StatusCode
    }
    if ($Status -ne 404) { throw "Metrics must not be accessible through the frontend (expected HTTP 404, got $Status)." }
    $Query = [Uri]::EscapeDataString('up{job="gitscope"}')
    $Deadline = (Get-Date).AddSeconds(90)
    $Ready = $false
    do {
        try {
            $Scrape = Invoke-RestMethod -TimeoutSec 5 "http://127.0.0.1:19090/api/v1/query?query=$Query"
            $Grafana = Invoke-RestMethod -TimeoutSec 5 "http://127.0.0.1:13000/api/health"
            $Ready = $Scrape.status -eq "success" -and @($Scrape.data.result).Count -eq 1 -and $Scrape.data.result[0].value[1] -eq "1" -and $Grafana.database -eq "ok"
        } catch {
            $Ready = $false
        }
        if (-not $Ready) { Start-Sleep -Seconds 3 }
    } while (-not $Ready -and (Get-Date) -lt $Deadline)
    if (-not $Ready) { throw "Prometheus scrape or Grafana health failed." }
    Write-Host "GitScope monitoring smoke tests passed." -ForegroundColor Green
} finally {
    Pop-Location
}
