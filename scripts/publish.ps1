# Publishes the three packages to npm in dependency order (core → elements → react).
# npm opens a browser page to confirm each publish when your account uses 2FA.
#   powershell -ExecutionPolicy Bypass -File scripts\publish.ps1
$root = Split-Path -Parent $PSScriptRoot
foreach ($pkg in @("core", "elements", "react")) {
  $dir = Join-Path $root "packages\$pkg"
  $meta = Get-Content (Join-Path $dir "package.json") -Raw | ConvertFrom-Json
  $spec = "$($meta.name)@$($meta.version)"
  $published = cmd /c "npm view $spec version 2>nul"
  if ($published -eq $meta.version) {
    Write-Host "$spec is already published, skipping." -ForegroundColor Yellow
    continue
  }
  Write-Host "Publishing $spec ..." -ForegroundColor Cyan
  Push-Location $dir
  cmd /c "npm publish --access public"
  $code = $LASTEXITCODE
  Pop-Location
  if ($code -ne 0) {
    Write-Host "npm publish failed for $spec (exit $code)." -ForegroundColor Red
    exit $code
  }
}
Write-Host "All packages published." -ForegroundColor Green
