param([switch]$PrepareOnly)
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
  throw 'Instala e inicia Docker antes de preparar Supabase. Consulta docs/ACCESSIBILITY_REVIEW_534.md.'
}
docker info *> $null
if ($LASTEXITCODE -ne 0) { throw 'Docker no está disponible. Inicia el motor y vuelve a ejecutar el comando.' }
if (-not (Test-Path '.review-local/supabase/config.toml')) {
  node scripts/prepare-accessibility-review.mjs
  if ($LASTEXITCODE -ne 0) { throw 'No se pudo preparar el directorio de revisión.' }
}
$cli = @('--yes', 'supabase@3.5.0', '--workdir', '.review-local')
& npx.cmd @cli start --exclude studio,mailpit,edge-runtime,logflare,vector *> $null
if ($LASTEXITCODE -ne 0) { throw 'No se pudo iniciar Supabase local.' }
if (-not (Test-Path '.review-local/accounts.json') -and -not (Test-Path '.env.local')) {
  $status = & npx.cmd @cli status --output env 2>$null
  if ($LASTEXITCODE -ne 0) { throw 'No se pudo leer el estado local.' }
  $values = @{}
  foreach ($line in $status) {
    if ($line -match '^([A-Z_]+)="?(.*?)"?$') { $values[$Matches[1]] = $Matches[2] }
  }
  $env:REVIEW_SUPABASE_URL = 'http://127.0.0.1:55321'
  $env:REVIEW_ANON_KEY = $values['ANON_KEY']
  $env:REVIEW_SERVICE_ROLE_KEY = $values['SERVICE_ROLE_KEY']
  try {
    node scripts/seed-accessibility-review.mjs
    if ($LASTEXITCODE -ne 0) { throw 'Falló la preparación de cuentas. Consulta la recuperación en la guía.' }
  } finally {
    Remove-Item Env:REVIEW_SUPABASE_URL,Env:REVIEW_ANON_KEY,Env:REVIEW_SERVICE_ROLE_KEY -ErrorAction SilentlyContinue
  }
} elseif (-not (Test-Path '.review-local/accounts.json') -or -not (Test-Path '.env.local')) {
  throw 'La preparación anterior quedó incompleta. Consulta la recuperación en la guía.'
}
Write-Host 'Cuentas disponibles en .review-local/accounts.json. Acceso en http://127.0.0.1:3000/database/login'
if (-not $PrepareOnly) {
  npm.cmd run dev -- --hostname 127.0.0.1
  if ($LASTEXITCODE -ne 0) { throw 'La aplicación terminó con un error.' }
}
