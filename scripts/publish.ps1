
param(
  [switch]$Local,
  [switch]$Force,

  [Parameter(ValueFromRemainingArguments)]
  [string[]]$MessageParts
)

$_Force = if ($Force) { '--force' }

$Message = $(
  if ($MessageParts.Count -gt 0) { $MessageParts -join ' ' }
  else { "Auto-update $(Get-Date -Format 'yyyy-MM-dd HH:mm')" }
)

Write-Host "Commit: $Message"

pnpm check:type

if ($LASTEXITCODE -ne 0) {
  Write-Error "Type check failed."
  exit 1
}

pnpm check:lint:fix

if ($LASTEXITCODE -ne 0) {
  Write-Error "Lint check failed."
  exit 1
}

git add .
git status --short

if (-not (git status --porcelain)) {
  Write-Host "Nothing to commit."
  exit 0
}

git commit -m $Message

if ($LASTEXITCODE -ne 0) {
  Write-Error "Commit failed: skipping pull and push."
  exit 1
}

if ($Local) {
  Write-Host "Local mode: skipping pull and push."
  exit 0
}

$branch = git branch --show-current

if (-not $branch) {
  Write-Error "Detached HEAD: checkout a branch and retry!"
  exit 1
}

$hasUpstream = git rev-parse --abbrev-ref --symbolic-full-name "@{u}" 2>$null

if ($hasUpstream) {
  if (-not $Force) { git pull --rebase }

  if ($LASTEXITCODE -ne 0) {
    Write-Error "Pull failed: skipping push."
    exit 1
  }

  git push $_Force
}
else {
  git push -u origin $branch $_Force
}

if ($LASTEXITCODE -ne 0) {
  Write-Error "Push failed."
  exit 1
}
