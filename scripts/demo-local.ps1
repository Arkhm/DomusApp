[CmdletBinding()]
param([switch]$Reset)

$ErrorActionPreference = 'Stop'
$database = 'domusapp_m5_demo_test'
$apiUrl = 'http://localhost:3333'

# Nomes e volumes próprios evitam conflitos com os outros ambientes locais.
$composeOverride = @'
services:
  db:
    container_name: !reset null
    ports: !reset []
  api:
    container_name: !reset null
    environment: &push
      PUSH_ENABLED: ${PUSH_ENABLED:-false}
      EXPO_ACCESS_TOKEN: ${EXPO_ACCESS_TOKEN:-}
  notification-worker:
    environment: *push
  web:
    container_name: !reset null
    ports: !override ["127.0.0.1:5173:5173"]
'@

function Invoke-DemoCompose {
    # O Compose envia avisos para stderr mesmo quando termina com sucesso.
    $ErrorActionPreference = 'Continue'
    $composeOverride | docker compose -p domusapp-m5-demo -f docker-compose.yml -f - @args
    if ($LASTEXITCODE -ne 0) {
        throw "O Docker Compose falhou em '$($args[0])'. Confira o Docker Desktop e as portas locais."
    }
}

Push-Location (Join-Path $PSScriptRoot '..')
try {
    $addresses = @(Get-NetAdapter -Physical | Where-Object Status -eq Up |
        Get-NetIPAddress -AddressFamily IPv4 | Where-Object {
            $_.AddressState -eq 'Preferred' -and $_.IPAddress -notlike '169.254.*'
        } | Select-Object -ExpandProperty IPAddress -Unique)
    if ($addresses.Count -eq 0) {
        Write-Warning 'Nenhum IPv4 de rede local encontrado. Conecte o PC por Wi-Fi ou Ethernet.'
    } else {
        Write-Host "IPv4 da rede local: $($addresses -join ', ')"
    }

    if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
        throw 'Instale o Docker Desktop para iniciar a demonstração.'
    }
    $dockerHost = $env:DOCKER_HOST
    if ($env:DOCKER_CONTEXT -or -not $dockerHost) {
        $dockerHost = docker context inspect --format '{{.Endpoints.docker.Host}}'
        if ($LASTEXITCODE -ne 0) { throw 'Não foi possível identificar o contexto do Docker.' }
    }
    if ($dockerHost -notlike 'npipe:////./pipe/*') {
        throw 'Selecione o Docker Desktop local com contêineres Linux.'
    }
    docker info --format '{{.ServerVersion}}' | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Inicie o Docker Desktop e espere o motor ficar pronto.' }

    $services = (Invoke-DemoCompose config --format json | ConvertFrom-Json).services
    $apiEnv = $services.api.environment
    $url = $null
    if (-not [Uri]::TryCreate($apiEnv.DATABASE_URL, [UriKind]::Absolute, [ref]$url) -or
        $url.Scheme -ne 'mysql' -or $url.Host -ne 'db' -or $url.Port -ne 3306 -or
        $url.AbsolutePath -cne "/$database" -or $url.Query -or $url.Fragment -or
        $apiEnv.DATABASE_HOST -ne 'db' -or $apiEnv.DATABASE_PORT -ne '3306' -or
        $apiEnv.DATABASE_NAME -cne $database -or $services.db.environment.MYSQL_DATABASE -cne $database) {
        throw "Configure DATABASE_NAME=$database e DATABASE_URL no mesmo banco em db:3306. Nenhum banco foi alterado."
    }

    if ($apiEnv.PORT -ne '3333' -or $apiEnv.NODE_ENV -ne 'development' -or $apiEnv.MERCADO_PAGO_ACCESS_TOKEN) {
        throw 'A demo exige API_PORT=3333, NODE_ENV=development e MERCADO_PAGO_ACCESS_TOKEN vazio.'
    }

    Invoke-DemoCompose up -d
    Invoke-DemoCompose exec -T api npx prisma generate
    if ($Reset) {
        Write-Warning "Apagando e recriando somente o banco local $database."
        Invoke-DemoCompose exec -T api npx prisma migrate reset --force
        Invoke-DemoCompose exec -T api npx prisma db seed
    } else {
        Invoke-DemoCompose exec -T api npx prisma migrate deploy
    }

    Invoke-DemoCompose restart api payment-worker notification-worker

    $status = $null
    $limit = (Get-Date).AddMinutes(2)
    do {
        try {
            $status = Invoke-RestMethod -Uri "$apiUrl/api/status" -TimeoutSec 5
            if ($status.message -and $status.timestamp) { break }
        } catch {
            # A API ainda pode estar inicializando.
        }
        Start-Sleep -Seconds 2
    } while ((Get-Date) -lt $limit)
    if (-not ($status.message -and $status.timestamp)) {
        throw "A API não respondeu em $apiUrl/api/status. Consulte os logs do contêiner domusapp-m5-demo-api-1."
    }

    foreach ($address in $addresses) {
        Write-Host "No app, em Configurar servidor, digite http://${address}:3333"
    }
    Write-Host 'Painel no PC: http://localhost:5173'
} finally {
    Pop-Location
}
