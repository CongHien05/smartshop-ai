# PowerShell 7. Fresh disposable loopback cluster only. No existing connection URL.
[CmdletBinding()]
param([Parameter(Mandatory)][string]$Bin, [switch]$BaselineOnly, [switch]$LogicOnly)
$ErrorActionPreference = 'Stop'
$Bin = (Resolve-Path -LiteralPath $Bin).Path
$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../../..')).Path
$work = Join-Path ([IO.Path]::GetTempPath()) ('smartshop-video-' + [guid]::NewGuid().ToString('N'))
$data = Join-Path $work 'data'
$pw = Join-Path $work 'bootstrap.txt'
$port = Get-Random -Minimum 49000 -Maximum 59000
$database = 'smartshop_catalog_test'
$started = $false
$pg = @{}
# Keep connection settings local to this process. Never use environment service files.
foreach ($item in Get-ChildItem Env:PG*) {
    $pg[$item.Name] = $item.Value
    [Environment]::SetEnvironmentVariable($item.Name, $null, 'Process')
}
function Invoke-VideoBin([string]$Tool, [string[]]$Options) {
    & (Join-Path $Bin "$Tool.exe") @Options
    if ($LASTEXITCODE -ne 0) { throw "$Tool exit $LASTEXITCODE" }
}
function Invoke-VideoSql([string]$Query, [string]$File, [switch]$Atomic, [switch]$Runtime) {
    $opts = @('-X','-w','-qAt','-v','ON_ERROR_STOP=1','-d',$database)
    if ($Atomic) { $opts += '-1' }
    if ($Runtime) { $opts += @('-U','app_runtime') }
    if ($File) { $opts += @('-f', (Join-Path $PSScriptRoot $File)) }
    else { $opts += @('-c', $Query) }
    $original = $env:PGPASSWORD
    try {
        if ($Runtime) { $env:PGPASSWORD = $runtimePassword }
        Invoke-VideoBin psql $opts
    } finally { $env:PGPASSWORD = $original }
}
try {
    New-Item -ItemType Directory -Path $work | Out-Null
    $env:PGPASSWORD = [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
    $env:PGHOST = '127.0.0.1'
    $env:PGPORT = "$port"
    $env:PGUSER = 'postgres'
    $env:PGCLIENTENCODING = 'UTF8'
    $env:PGCONNECT_TIMEOUT = '4'
    Set-Content -LiteralPath $pw -Value $env:PGPASSWORD -Encoding ascii
    Invoke-VideoBin initdb @('-D',$data,'-U','postgres','-E','UTF8','--locale=C','-A','scram-sha-256',"--pwfile=$pw") | Out-Null
    Remove-Item -LiteralPath $pw
    Invoke-VideoBin pg_ctl @('-D',$data,'-l',(Join-Path $work 'pg.log'),'-o',"-h 127.0.0.1 -p $port",'-w','start')
    $started = $true
    Invoke-VideoBin createdb @('-w',$database)
    Invoke-VideoSql "select version(); create role authenticator nologin; create role anon nologin; create role authenticated nologin; create role service_role nologin; create schema auth; create table auth.users(id uuid primary key);"
    $files = @(Get-ChildItem (Join-Path $root 'supabase/migrations') -File -Filter '*.sql' | Where-Object { $_.Name -le '20261211200000_seller_catalog_storage_rls.sql' } | Sort-Object Name)
    if ($files.Count -ne 14) { throw 'Expected 14 baseline migrations' }
    for ($index=0; $index -lt 14; $index++) {
        Invoke-VideoBin psql @('-X','-w','-qAt','-v','ON_ERROR_STOP=1','-d',$database,'-1','-f',$files[$index].FullName)
        if ($index -eq 4) { Invoke-VideoSql -File 'media_audit_test.sql' }
    }
    $inventory = Invoke-VideoSql -File 'schema_test.sql'
    if ($inventory -ne 'PASS|16|16|0|[]') { throw "Inventory $inventory" }
    "schema_test $inventory"
    # Only reuse INSERTs, never fixture roles or policy setup.
    foreach ($fixture in 'public_catalog_fixture.sql','cart_access_fixture.sql','admin_governance_access_fixture.sql') {
        $src = Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot $fixture)
        $rows = $src.Substring($src.IndexOf('INSERT INTO auth.users'))
        if ($rows -match '(?im)^\s*(grant|alter|revoke|create|drop|\\)') { throw "Fixture changed: $fixture" }
        Invoke-VideoSql $rows -Atomic
    }
    # Ephemeral SCRAM credential. No secret in arguments, workspace files or evidence.
    $runtimePassword = [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
    $env:PGVIDEO_SECRET = $runtimePassword
    try {
        @'
\getenv secret PGVIDEO_SECRET
ALTER ROLE app_runtime PASSWORD :'secret';
'@ | & (Join-Path $Bin 'psql.exe') -X -w -qAt -v ON_ERROR_STOP=1 -d $database
        if ($LASTEXITCODE -ne 0) { throw 'Scratch credential setup failed' }
    } finally { $env:PGVIDEO_SECRET = $null }
    Invoke-VideoSql -File 'seller_catalog_rls_test.sql' -Runtime
    Invoke-VideoSql -File 'video_ai_rls_test.sql' -Runtime
    if ($LogicOnly -and !$BaselineOnly) {
        $env:PGOPTIONS = '-c smartshop.video_unit=isolated'
        Invoke-VideoSql -File 'video_ai_logic.sql' -Atomic
        Invoke-VideoSql -File 'video_ai_logic_test.sql'
        & (Join-Path $PSScriptRoot 'video_ai_concurrency.ps1') -Bin $Bin
        Invoke-VideoSql -File 'video_ai_rls_test.sql' -Runtime
    } elseif (!$BaselineOnly) {
        $migration = Join-Path $root 'supabase/migrations/20261218120000_video_ai_rls.sql'
        $env:PGOPTIONS = '-c smartshop.video_unit=isolated'
        Invoke-VideoBin psql @('-X','-w','-qAt','-v','ON_ERROR_STOP=1','-d',$database,'-1','-f',$migration)
        $inventory = Invoke-VideoSql -File 'schema_test.sql'
        if ($inventory -ne 'PASS|16|16|0|[]') { throw "After #15: $inventory" }
        "schema_test #15 $inventory"
        Invoke-VideoSql -File 'video_ai_q5_acl_test.sql' -Runtime
        Invoke-VideoSql -File 'video_ai_q5_roles_test.sql'
        Invoke-VideoSql -File 'video_ai_rls_test.sql' -Runtime
        Invoke-VideoSql -File 'video_ai_logic_test.sql' -Runtime
        $env:PGUSER = 'app_runtime'
        $env:PGPASSWORD = $runtimePassword
        & (Join-Path $PSScriptRoot 'video_ai_concurrency.ps1') -Bin $Bin
    }
} finally {
    foreach ($name in 'PGPASSWORD','PGHOST','PGPORT','PGUSER','PGCLIENTENCODING','PGCONNECT_TIMEOUT','PGOPTIONS') {
        [Environment]::SetEnvironmentVariable($name, $null, 'Process')
    }
    foreach ($name in $pg.Keys) { [Environment]::SetEnvironmentVariable($name, $pg[$name], 'Process') }
    if ($started) { Invoke-VideoBin pg_ctl @('-D',$data,'-m','fast','-w','stop') }
    $scratch = [IO.Path]::GetFullPath($work)
    if ((Split-Path -Parent $scratch) -eq [IO.Path]::TrimEndingDirectorySeparator([IO.Path]::GetTempPath()) -and
        (Split-Path -Leaf $scratch) -match '^smartshop-video-[a-f0-9]{32}$' -and
        (Test-Path -LiteralPath $scratch) -and !(Test-Path -LiteralPath (Join-Path $data 'postmaster.pid'))) {
        Remove-Item -LiteralPath $scratch -Recurse -Force
    }
}
