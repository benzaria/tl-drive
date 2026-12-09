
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
	Write-Error '$File not presented'
	exit 1
}

$Candidates = @(
	"test/$File.ts"
	"test/$File.test.ts"
)

$Resolved = $Candidates | Where-Object { Test-Leaf $_ } | Select-Object -First 1

if (-not $Resolved) {
	Write-Error "'$File' not found"
	exit 1
}

node --trace-uncaught --watch --watch-path=src $Resolved @Rest

exit $LASTEXITCODE
