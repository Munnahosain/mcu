param(
  [string]$Version = ""
)

$ErrorActionPreference = "Stop"
$PSNativeCommandUseErrorActionPreference = $false
$repoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $repoRoot

$rootVersion = node -p "require('./package.json').version"
$desktopVersion = node -p "require('./electron/package.json').version"
if ($rootVersion -ne $desktopVersion) {
  throw "Root package version ($rootVersion) and desktop package version ($desktopVersion) must match."
}

if ([string]::IsNullOrWhiteSpace($Version)) { $Version = $rootVersion }
$tag = "v$Version"
if ($Version -ne $rootVersion) { throw "Requested version $Version does not match package version $rootVersion." }
git rev-parse --verify "refs/tags/$tag" *> $null
if ($LASTEXITCODE -ne 0) { throw "Create and push tag $tag before publishing this build." }

gh auth status *> $null
if ($LASTEXITCODE -ne 0) { throw "GitHub CLI is not authenticated. Run 'gh auth login' once, then retry." }

npm run dist
if ($LASTEXITCODE -ne 0) { throw "Windows installer build failed." }

$artifacts = @(Get-ChildItem -LiteralPath (Join-Path $repoRoot "release") -File | Where-Object {
  $_.Name -eq "latest.yml" -or ($_.Name -match '^MCUSTOCK-AI-Setup-' -and $_.Name -match '\.(exe|blockmap)$')
})
if (-not ($artifacts | Where-Object { $_.Extension -eq ".exe" })) { throw "The installer executable was not produced." }
if (-not ($artifacts | Where-Object { $_.Name -eq "latest.yml" })) { throw "latest.yml was not produced; refusing to publish an updater-incomplete release." }

$releaseExists = $true
gh release view $tag *> $null
if ($LASTEXITCODE -ne 0) { $releaseExists = $false }
$assetPaths = @($artifacts | ForEach-Object { $_.FullName })
if ($releaseExists) {
  gh release upload $tag @assetPaths --clobber
  if ($LASTEXITCODE -ne 0) { throw "Uploading release assets failed." }
} else {
  gh release create $tag @assetPaths --verify-tag --latest --title "MCUSTOCK AI $tag" --generate-notes
  if ($LASTEXITCODE -ne 0) { throw "Creating the GitHub release failed." }
}

Write-Host "Published $tag with the Windows installer and updater feed."
