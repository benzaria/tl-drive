
function Import-EnvJson([string]$Path = '^.?env\.json[c5]?$') {
  $File = Get-ChildItem -File -Force
        | Where-Object Name -match $Path
        | Select-Object -First 1

  if (-not $File) { return }

  $Config = Get-Json $File.fullName
  $Config.PSObject.Properties | ForEach-Object {
    if ($_.Name -eq '$schema') { return }

    Set-Item "Env:$($_.Name)" $_.Value
  }
}

function Test-Leaf([string]$File) {
  if ([string]::IsNullOrWhiteSpace($File)) { return $false }
  Test-Path "$File" -PathType Leaf
}

function Get-Json([string]$File) {
  if (-not (Test-Leaf $File)) { return $null }
  Get-Content $File -Raw | ConvertFrom-Json
}

function Get-MainScript() {
  (Get-Json 'package.json')?.main
}
