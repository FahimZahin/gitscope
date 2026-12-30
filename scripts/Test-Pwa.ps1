# Local Docker frontend smoke test. Does not install anything or access GitHub.
$ErrorActionPreference = "Stop"
$Origin = "http://127.0.0.1:5174"
function Get-LocalResource([string]$Path) {
    $Response = Invoke-WebRequest -UseBasicParsing -Uri ($Origin + $Path) -MaximumRedirection 0
    if ($Response.StatusCode -ne 200) { throw "Resource unavailable: $Path" }
    return $Response
}
function Get-TextContent($Response) {
    if ($Response.Content -is [byte[]]) { return [Text.Encoding]::UTF8.GetString($Response.Content) }
    return [string]$Response.Content
}
$Index = Get-LocalResource "/"
if ((Get-TextContent $Index) -notmatch 'href="/manifest\.webmanifest"') { throw "Manifest link missing." }
$ManifestResponse = Get-LocalResource "/manifest.webmanifest"
$Manifest = (Get-TextContent $ManifestResponse) | ConvertFrom-Json
if ($Manifest.id -ne "/" -or $Manifest.start_url -ne "/" -or $Manifest.scope -ne "/" -or $Manifest.display -ne "standalone") {
    throw "Invalid manifest settings."
}
$Worker = Get-LocalResource "/sw.js"
if ($Worker.Headers["Content-Type"] -notmatch "javascript" -or (Get-TextContent $Worker) -notmatch "gitscope-offline-") {
    throw "Service worker missing or served with an invalid MIME type."
}
$Offline = Get-LocalResource "/offline.html"
if ((Get-TextContent $Offline) -notmatch "Connection unavailable" -or (Get-TextContent $Offline) -match "<script") {
    throw "Invalid offline fallback."
}
foreach ($Icon in $Manifest.icons) {
    if ($Icon.src -notmatch '^/pwa/icon-[a-z0-9-]+\.png$') { throw "Invalid icon path." }
    $Image = Get-LocalResource $Icon.src
    if ($Image.Headers["Content-Type"] -notmatch "image/png" -or $Image.RawContentLength -lt 100) {
        throw "Invalid app icon: $($Icon.src)"
    }
}
Write-Host "Manifest, service worker, offline page and app icons are available."
Write-Host "GitScope PWA smoke tests passed."
