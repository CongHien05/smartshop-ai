# Local-only regression runner for Sprint 11C. New scratch cluster; no existing DSN.
[CmdletBinding()]
param([Parameter(Mandatory)][string]$Bin, [switch]$LiveT019Only, [switch]$RecommendationOnly)
$ErrorActionPreference = 'Stop'
if ($RecommendationOnly -and $LiveT019Only) {throw 'Incompatible test modes'}
if ($LiveT019Only -and ($env:SMARTSHOP_GEMINI_LIVE_EVAL -cne 'approved' -or
    $env:SMARTSHOP_GEMINI_MODEL -cne 'gemini-3.5-flash-lite' -or
    $env:SMARTSHOP_GEMINI_PACE_MS -cne '15000' -or
    [string]::IsNullOrWhiteSpace($env:SMARTSHOP_GEMINI_API_KEY))) {
    throw 'Missing approved T019 live configuration'
}
$Bin = (Resolve-Path -LiteralPath $Bin).Path
$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../../..')).Path
$work = Join-Path ([IO.Path]::GetTempPath()) ('smartshop-11c-pg-' + [guid]::NewGuid().ToString('N'))
$data = Join-Path $work 'data'
$baseDb = 'review_11c_base'
$fixtureDb = 'smartshop_catalog_test'
$port = Get-Random -Minimum 49000 -Maximum 59000
$started = $false
$failures = [System.Collections.Generic.List[string]]::new()
$saved = @{}
$clearPattern = if ($LiveT019Only) {'^(PG|SMARTSHOP_.*DB_URL)'} else {'^(PG|SMARTSHOP_.*(?:DB_URL|GEMINI))'}
foreach ($item in Get-ChildItem Env: | Where-Object {$_.Name -match $clearPattern}) {
    $saved[$item.Name]=$item.Value
    [Environment]::SetEnvironmentVariable($item.Name,$null,'Process')
}
function Invoke-ScratchBin([string]$Tool,[string[]]$Options) {
    & (Join-Path $Bin "$Tool.exe") @Options
    if ($LASTEXITCODE -ne 0) {throw "$Tool exit $LASTEXITCODE"}
}
function Invoke-ScratchSql([string]$Db,[string]$Query,[string]$File) {
    $opts=@('-X','-w','-qAt','-v','ON_ERROR_STOP=1','-d',$Db)
    if ($File) {$opts+=@('-1','-f',$File)} else {$opts+=@('-c',$Query)}
    Invoke-ScratchBin psql $opts
}
function Set-ScratchPassword([string]$Role,[string]$Secret) {
    $env:PG11C_SECRET=$Secret
    try {
        @"
\getenv secret PG11C_SECRET
ALTER ROLE $Role PASSWORD :'secret';
"@ | & (Join-Path $Bin 'psql.exe') -X -w -qAt -v ON_ERROR_STOP=1 -d $baseDb
        if ($LASTEXITCODE -ne 0) {throw 'Scratch credential setup failed'}
    } finally {$env:PG11C_SECRET=$null}
}
function New-ScratchFixture([string]$Template,[string]$Name=$fixtureDb,[string]$Fixture) {
    # All names are fixed and all commands use this newly initialized loopback cluster.
    if ($Name -notin @($fixtureDb,'smartshop_t014_context_test')) {throw 'Unexpected fixture database'}
    Invoke-ScratchSql $baseDb "DROP DATABASE IF EXISTS $Name"
    Invoke-ScratchBin createdb @('-w','-T',$Template,$Name)
    if ($Fixture) {Invoke-ScratchSql $Name '' (Join-Path $PSScriptRoot $Fixture)}
}
function Invoke-EdgeSuite([string]$File,[hashtable]$Variables,[string]$Filter) {
    $dbEnv='PGSSLNEGOTIATION,PGIDLE_TIMEOUT,PGCONNECT_TIMEOUT,PGMAX_LIFETIME,PGMAX_PIPELINE,PGBACKOFF,PGKEEP_ALIVE,PGDEBUG,PGPUBLICATIONS,PGTARGET_SESSION_ATTRS,PGTARGETSESSIONATTRS,PGAPPNAME'
    $allow=@($Variables.Keys) -join ','
    if ($allow) {$allow+=",$dbEnv"} else {$allow=$dbEnv}
    foreach ($key in $Variables.Keys) {[Environment]::SetEnvironmentVariable($key,$Variables[$key],'Process')}
    Push-Location (Join-Path $root 'supabase/functions')
    try {
        $net='127.0.0.1'
        if ($LiveT019Only) {
            if ($File -ne 'ai_eval_t019_test.ts' -or $Filter -ne 'Real PostgreSQL') { throw 'Unexpected live suite' }
            $net+=',generativelanguage.googleapis.com:443'
            $allow+=',SMARTSHOP_GEMINI_API_KEY,SMARTSHOP_GEMINI_MODEL,SMARTSHOP_GEMINI_LIVE_EVAL,SMARTSHOP_GEMINI_PACE_MS'
        }
        $opts=@('test','--cached-only','--frozen','--no-prompt',"--allow-net=$net",'--allow-read=../tests/fixtures',"--allow-env=$allow","../tests/edge/$File")
        if ($Filter) {$opts+=@('--filter',"/$Filter/")}
        & deno @opts
        $code=$LASTEXITCODE
        "SUITE $File filter [$Filter] exit $code"
        if ($code -ne 0) {$failures.Add("$File [$Filter]")}
    } finally {
        Pop-Location
        foreach ($key in $Variables.Keys) {[Environment]::SetEnvironmentVariable($key,$null,'Process')}
    }
}
try {
    New-Item -ItemType Directory -Path $work | Out-Null
    $env:PGPASSWORD=[Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
    $env:PGHOST='127.0.0.1'; $env:PGPORT="$port"; $env:PGUSER='pgsuper'
    $env:PGCLIENTENCODING='UTF8'; $env:PGCONNECT_TIMEOUT='4'
    # initdb on Windows opens --pwfile as a path. Use a current-user pipe so
    # the random SCRAM bootstrap secret never enters a file or command line.
    $pipeName = 'smartshop-init-' + [guid]::NewGuid().ToString('N')
    $pipe = [IO.Pipes.NamedPipeServerStream]::new($pipeName, 'Out', 1, 'Byte', 'Asynchronous,CurrentUserOnly')
    try {
        $connected = $pipe.WaitForConnectionAsync()
        $init = Start-Process -FilePath (Join-Path $Bin 'initdb.exe') -WindowStyle Hidden -PassThru -ArgumentList @(
            '-D', ('"' + $data + '"'), '-U','pgsuper','-E','UTF8','--locale=C','-A','scram-sha-256',"--pwfile=\\.\pipe\$pipeName")
        if (!$connected.Wait(15000)) { throw 'Scratch initdb pipe timeout' }
        $pipe.Write([Text.Encoding]::ASCII.GetBytes($env:PGPASSWORD + "`n"))
    } finally { $pipe.Dispose() }
    if (!$init.WaitForExit(60000) -or $init.ExitCode -ne 0) { throw 'Scratch initdb failed' }
    if ($RecommendationOnly) {
        # Tách stdout/stderr của tiến trình nền khỏi pipeline PowerShell trên Windows.
        $ctl = Start-Process -FilePath (Join-Path $Bin 'pg_ctl.exe') -WindowStyle Hidden -PassThru -ArgumentList @(
            '-D', ('"' + $data + '"'), '-l', ('"' + (Join-Path $work 'pg.log') + '"'), '-o', ('"-h 127.0.0.1 -p ' + $port + '"'), '-w','start'
        ) -RedirectStandardOutput (Join-Path $work 'ctl.out') -RedirectStandardError (Join-Path $work 'ctl.err')
        if (!$ctl.WaitForExit(60000)) {throw 'Scratch startup timeout'}
        if ($ctl.ExitCode -ne 0) {throw 'Scratch startup failed'}
    } else {
        Invoke-ScratchBin pg_ctl @('-D',$data,'-l',(Join-Path $work 'pg.log'),'-o',"-h 127.0.0.1 -p $port",'-w','start')
    }
    $started=$true
    Invoke-ScratchBin createdb @('-w',$baseDb)
    Invoke-ScratchSql $baseDb 'create role authenticator nologin; create role anon nologin; create role authenticated nologin; create role service_role nologin; create schema auth; create table auth.users(id uuid primary key); select version();'
    $files=@(Get-ChildItem (Join-Path $root 'supabase/migrations') -File -Filter '*.sql' | Sort-Object Name)
    if ($files.Count -ne 15) {throw 'Expected 15 migrations'}
    for ($i=0;$i -lt 15;$i++){
        Invoke-ScratchSql $baseDb '' $files[$i].FullName
        $version=$i+1
        if (!$LiveT019Only -and !$RecommendationOnly -and $version -in 6,7,14,15){Invoke-ScratchBin createdb @('-w','-T',$baseDb,"review_11c_$version")}
    }
    $runtimePassword=[Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
    Set-ScratchPassword app_runtime $runtimePassword
    $runtime="postgresql://app_runtime:$runtimePassword@127.0.0.1:$port/$fixtureDb"
    $observer="postgresql://pgsuper:$env:PGPASSWORD@127.0.0.1:$port/$fixtureDb"

    if ($RecommendationOnly) {
        New-ScratchFixture -Template $baseDb -Fixture 'orders_access_fixture.sql'
        Invoke-EdgeSuite 'recommendation_test.ts' @{SMARTSHOP_RECOMMENDATION_DB_URL=$runtime; SMARTSHOP_RECOMMENDATION_OBSERVER_URL=$observer} ''
        if ($failures.Count) {throw 'Recommendation suite failed'}
        return
    }
    if ($LiveT019Only) {
        Invoke-ScratchBin createdb @('-w','-T',$baseDb,$fixtureDb)
        Invoke-EdgeSuite 'ai_eval_t019_test.ts' @{SMARTSHOP_AI_EVAL_DB_URL=$runtime;SMARTSHOP_AI_EVAL_OBSERVER_DB_URL=$observer} 'Real PostgreSQL'
        if ($failures.Count) {throw 'Live T019 failed. Do not retry.'}
        return
    }

    # Previously unaccounted 7 T014 context tests, using current #15 without synthetic grants.
    New-ScratchFixture -Template 'review_11c_15' -Name 'smartshop_t014_context_test'
    Invoke-EdgeSuite 'db_context_test.ts' @{SMARTSHOP_T014_TEST_DB_URL="postgresql://app_runtime:$runtimePassword@127.0.0.1:$port/smartshop_t014_context_test"} 'T014|T013'

    # Historical suites explicitly expected #6 fixture reader and #7 barrier inventory.
    New-ScratchFixture -Template 'review_11c_6' -Fixture 'public_catalog_fixture.sql'
    $readerPassword=[Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
    Set-ScratchPassword catalog_test_reader $readerPassword
    Invoke-EdgeSuite 'public_catalog_test.ts' @{SMARTSHOP_CATALOG_READER_DB_URL="postgresql://catalog_test_reader:$readerPassword@127.0.0.1:$port/$fixtureDb";SMARTSHOP_CATALOG_RUNTIME_DB_URL=$runtime} 'catalog PostgreSQL'
    Invoke-ScratchSql $baseDb "DROP DATABASE $fixtureDb"
    Invoke-ScratchSql $baseDb 'DROP ROLE catalog_test_reader;'
    New-ScratchFixture -Template 'review_11c_7' -Fixture 'public_catalog_access_fixture.sql'
    Invoke-EdgeSuite 'public_catalog_access_test.ts' @{SMARTSHOP_CATALOG_RUNTIME_DB_URL=$runtime} 'catalog app_runtime'
    New-ScratchFixture -Template 'review_11c_15' -Fixture 'public_catalog_access_fixture.sql'
    Invoke-EdgeSuite 'public_catalog_access_test.ts' @{SMARTSHOP_CATALOG_RUNTIME_DB_URL=$runtime} 'ALLOW|DENY'

    # #14 sealed gate and #15 full Video/AI HTTP.
    New-ScratchFixture -Template 'review_11c_14' -Fixture 'seller_catalog_access_fixture.sql'
    Invoke-EdgeSuite 'video_ai_access_test.ts' @{SMARTSHOP_VIDEO_AI_SEALED_DB_URL=$runtime} 'Sealed baseline'
    New-ScratchFixture -Template 'review_11c_15' -Fixture 'seller_catalog_access_fixture.sql'
    $original=$env:PGPASSWORD
    try {
        $env:PGPASSWORD=$runtimePassword
        Invoke-ScratchBin psql @('-X','-w','-qAt','-v','ON_ERROR_STOP=1','-U','app_runtime','-d',$fixtureDb,'-f',(Join-Path $PSScriptRoot 'video_ai_q5_acl_test.sql'))
    } finally {$env:PGPASSWORD=$original}
    Invoke-EdgeSuite 'video_ai_access_test.ts' @{SMARTSHOP_VIDEO_AI_ACCESS_DB_URL=$runtime;SMARTSHOP_VIDEO_AI_OBSERVER_DB_URL=$observer} 'Real PostgreSQL'

    # T019 benchmark owns its seed and must run in a clean schema.
    New-ScratchFixture -Template 'review_11c_15'
    Invoke-EdgeSuite 'ai_eval_t019_test.ts' @{SMARTSHOP_AI_EVAL_DB_URL=$runtime;SMARTSHOP_AI_EVAL_OBSERVER_DB_URL=$observer;SMARTSHOP_GEMINI_LIVE_EVAL='disabled';SMARTSHOP_GEMINI_API_KEY='';SMARTSHOP_GEMINI_MODEL='';SMARTSHOP_GEMINI_PACE_MS='0'} 'Real PostgreSQL'

    # Related #15 regressions on fresh fixture DB per suite; historical sealed
    # tests are intentionally covered by earlier evidence, not double-counted.
    foreach ($suite in @(
        @('cart_access_test.ts','cart_access_fixture.sql','CART'),
        @('addresses_access_test.ts','addresses_access_fixture.sql','ADDRESS'),
        @('checkout_access_test.ts','checkout_access_fixture.sql','CHECKOUT'),
        @('orders_access_test.ts','orders_access_fixture.sql','ORDERS'),
        @('identity_gateway_access_test.ts','identity_shop_access_fixture.sql','IDENTITY'),
        @('admin_governance_access_test.ts','admin_governance_access_fixture.sql','ADMIN'),
        @('seller_products_access_test.ts','seller_catalog_access_fixture.sql','SELLER')
    )) {
        New-ScratchFixture -Template 'review_11c_15' -Fixture $suite[1]
        $vars=@{}
        $vars["SMARTSHOP_$($suite[2])_ACCESS_DB_URL"]=$runtime
        if ($suite[2] -notin @('CART','ADDRESS')) {$vars["SMARTSHOP_$($suite[2])_OBSERVER_DB_URL"]=$observer}
        $filter = switch ($suite[2]) {
            'CART' {'Cart production RLS'}
            'ADDRESS' {'Address production RLS'}
            'CHECKOUT' {'TC-ORDER|AC-UC|DB-CONC'}
            'ORDERS' {'TC-AUTH|TC-ORDER|DB-CONC'}
            'IDENTITY' {'US[1-4]'}
            'ADMIN' {'TC-ADMIN|R08'}
            'SELLER' {'TC-AUTH|DB-CONC'}
        }
        Invoke-EdgeSuite $suite[0] $vars $filter
    }
    if ($failures.Count) {throw "Regression failed: $($failures -join ', ')"}
} finally {
    if ($started) {Invoke-ScratchBin pg_ctl @('-D',$data,'-m','fast','-w','stop')}
    foreach ($item in Get-ChildItem Env: | Where-Object {$_.Name -match $clearPattern}) {[Environment]::SetEnvironmentVariable($item.Name,$null,'Process')}
    foreach ($name in $saved.Keys) {[Environment]::SetEnvironmentVariable($name,$saved[$name],'Process')}
    $scratch=[IO.Path]::GetFullPath($work)
    if ((Split-Path -Parent $scratch) -eq [IO.Path]::TrimEndingDirectorySeparator([IO.Path]::GetTempPath()) -and
        (Split-Path -Leaf $scratch) -match '^smartshop-11c-pg-[a-f0-9]{32}$' -and
        (Test-Path -LiteralPath $scratch) -and !(Test-Path -LiteralPath (Join-Path $data 'postmaster.pid'))) {
        Remove-Item -LiteralPath $scratch -Recurse -Force
    }
}
