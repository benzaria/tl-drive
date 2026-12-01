
param(
	[switch]$Test,
	[switch]$Prod,
	[string]$File,

	[Parameter(ValueFromRemainingArguments)]
  [string[]]$Rest
)

. "$PSScriptRoot/helpers.ps1"

if (-not $File) { 
	Write-Error '$File not presented'
	exit 1
}

if (Test-Leaf "test/$File.ts") {
	. "$PSScriptRoot/start.ps1" "test/$File.ts" @Rest
}

elseif (Test-Leaf "test/$File.test.ts") {
	. "$PSScriptRoot/start.ps1" "test/$File.test.ts" @Rest
}

else {
	Write-Error "'$File' not found"
	exit 1
}
