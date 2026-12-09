
param(
	[switch]$Test,
	[switch]$Prod,
	[string]$File,

	[Parameter(ValueFromRemainingArguments)]
    [string[]]$Rest
)

. "$PSScriptRoot/helpers.ps1"

Import-EnvJson

if ($Test) { $env:TEST = $true }
if ($Prod) { $env:PROD = $true }

if (-not $File) { 
	$File = Get-MainScript
}

$Candidates = @(
	$File
	"$File.ts"
  "src/$File"
	"src/$File.ts"
)

$Resolved = $Candidates | Where-Object { Test-Leaf $_ } | Select-Object -First 1

if (-not $Resolved) {
	Write-Error "'$File' not found"
	exit 1
}

node --trace-uncaught $Resolved @Rest
exit $LASTEXITCODE
