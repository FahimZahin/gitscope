$ErrorActionPreference = "Stop"

$ProjectRoot = Split-Path -Parent $PSScriptRoot

Set-Location "$ProjectRoot\backend"

$Account = gh api user --hostname github.com --jq ".login"

if ($LASTEXITCODE -ne 0 -or $Account -ne "FahimZahin") {
    throw "Expected authenticated GitHub account FahimZahin."
}

$Token = gh auth token --hostname github.com

if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($Token)) {
    throw "GitHub CLI authentication unavailable."
}

$Jar = Get-ChildItem -LiteralPath ".\target" -Filter "*.jar" |
    Where-Object { $_.Name -notmatch "sources|javadoc" } |
    Select-Object -First 1

if (-not $Jar) {
    throw "Backend JAR missing. Run Maven clean verify first."
}

$PreviousToken = $env:GITSCOPE_GITHUB_TOKEN

try {
    $env:GITSCOPE_GITHUB_TOKEN = $Token.Trim()

    Remove-Variable Token -ErrorAction SilentlyContinue

    Write-Host "GitScope authenticated backend starting..." -ForegroundColor Green
    Write-Host "GitHub credentials loaded for this process only." -ForegroundColor Green

    java -jar $Jar.FullName

    if ($LASTEXITCODE -ne 0) {
        throw "Backend process exited with an error."
    }
}
finally {
    $env:GITSCOPE_GITHUB_TOKEN = $PreviousToken
    Remove-Variable Token -ErrorAction SilentlyContinue
}