# Install only versioned code. The lookup reads the current private rosters in place.
[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$sourceRoot = Split-Path -Parent $PSScriptRoot
$destinationRoot = Join-Path $env:LOCALAPPDATA 'WorkOS\Directory'
$modules = @(
  'patient-directory', 'patient-names', 'workos-ui', 'patient-links',
  'il-data', 'contact-fields', 'clinic-contacts', 'tmg-data',
  'clinic-roster-repository', 'maid-lifecycle', 'maid-assessment', 'maid-provision',
  'oat-roster-repository', 'oat-schedule', 'oat-patient-status', 'oat-identifiers'
)
$paths = @($modules | ForEach-Object { "public\$_.mjs" }) + @('scripts\patient-lookup.mjs')
foreach ($folder in 'public','scripts') {
  [System.IO.Directory]::CreateDirectory((Join-Path $destinationRoot $folder)) | Out-Null
}
foreach ($relative in $paths) {
  $source = Join-Path $sourceRoot $relative
  $target = Join-Path $destinationRoot $relative
  Copy-Item -LiteralPath $source -Destination $target -Force
  if ((Get-FileHash -LiteralPath $source).Hash -ne (Get-FileHash -LiteralPath $target).Hash) {
    throw "Could not verify $relative"
  }
}
Write-Output (Join-Path $destinationRoot 'scripts\patient-lookup.mjs')
