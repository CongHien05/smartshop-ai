# Called only from video_ai_local.ps1 with its generated scratch credentials.
param([Parameter(Mandatory)][string]$Bin)
$ErrorActionPreference = 'Stop'
if ($env:PGHOST -ne '127.0.0.1' -or $env:PGUSER -notin 'app_runtime','postgres' -or $env:PGOPTIONS -ne '-c smartshop.video_unit=isolated') {
    throw 'Use video_ai_local.ps1'
}
$psql = Join-Path $Bin 'psql.exe'
$options = @('-X','-w','-qAt','-v','ON_ERROR_STOP=1','-d','smartshop_catalog_test')
function Read-VideoResult([string]$Sql) {
    $result = & $psql @options -c $Sql
    if ($LASTEXITCODE -ne 0) { throw 'Probe failed' }
    return $result
}
function New-VideoConnection([string]$Name) {
    $info = [Diagnostics.ProcessStartInfo]::new()
    $info.FileName = $psql
    foreach ($arg in $options) { $info.ArgumentList.Add($arg) }
    $info.Environment['PGAPPNAME'] = $Name
    $info.UseShellExecute = $false
    $info.CreateNoWindow = $true
    $info.RedirectStandardInput = $true
    $info.RedirectStandardOutput = $true
    $info.RedirectStandardError = $true
    return [Diagnostics.Process]::Start($info)
}
function Wait-VideoResult($Connection) {
    $line = $Connection.StandardOutput.ReadLineAsync()
    if (!$line.Wait(10000)) { throw 'Timed out waiting for video test' }
    if ($null -eq $line.Result) { throw $Connection.StandardError.ReadToEnd() }
    return $line.Result
}
$actor = "BEGIN; SET LOCAL app.actor_kind='authenticated'; SET LOCAL app.actor_id='10000000-0000-4000-8000-000000000001'; SET LOCAL statement_timeout='9s';"
$label = if ($env:PGUSER -eq 'app_runtime') { 'Q5_RUNTIME' } else { 'LOGIC_ONLY' }
if ((Read-VideoResult 'SELECT session_user = current_user AND session_user = (SELECT usename FROM pg_stat_activity WHERE pid=pg_backend_pid());') -ne 't') { throw 'Login mismatch' }
foreach ($mode in 'commit','rollback','delete','moderation','product') {
    $vid = Read-VideoResult "$actor SELECT app.open_seller_video_upload('video/mp4',100)->>'video_id'; COMMIT;"
    if ($vid -notmatch '^[a-f0-9-]{36}$') { throw 'Bad fixture ID' }
    $key = "videos/20000000-0000-4000-8000-000000000001/$vid/100.mp4"
    $call = "SELECT app.finalize_seller_video_upload('$vid','$key',100,"
    $publishRace = $mode -in 'moderation','product'
    $product = '40000000-0000-4000-8000-000000000001'
    if ($publishRace) {
        if ((Read-VideoResult "$actor $call 1,'video/mp4')->>'upload_status'; COMMIT;") -ne 'ready') { throw 'Publish fixture failed' }
        $target = if ($mode -eq 'product') { $product } else { $vid }
        $type = if ($mode -eq 'product') { 'product' } else { 'video' }
        $admin = $actor.Replace('10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001')
    }
    $first = New-VideoConnection "video_leader"
    $other = New-VideoConnection "video_follower"
    try {
        if ($publishRace) {
            $first.StandardInput.WriteLine("$admin SELECT 1 FROM app.hide_content('$type','$target',gen_random_uuid());")
        } elseif ($mode -eq 'delete') {
            $first.StandardInput.WriteLine("$actor SELECT 1 FROM app.soft_delete_seller_video('$vid');")
        } else {
            $first.StandardInput.WriteLine("$actor $call 1,'video/mp4')->>'duration_ms';")
        }
        if ((Wait-VideoResult $first) -ne '1') { throw 'Missing first lock' }
        if ($publishRace) {
            $other.StandardInput.WriteLine("$actor SELECT app.update_seller_video('$vid',jsonb_build_object('is_public',true,'product_ids',ARRAY['$product'])); COMMIT;")
        } else {
            $other.StandardInput.WriteLine("$actor $call 2,'video/mp4')->>'duration_ms'; COMMIT;")
        }
        $other.StandardInput.Close()
        $locked = $false
        for ($i=0; $i -lt 35; $i++) {
            if ((Read-VideoResult "SELECT EXISTS(SELECT FROM pg_stat_activity a JOIN pg_stat_activity b ON b.pid=ANY(pg_blocking_pids(a.pid)) WHERE a.application_name='video_follower' AND b.application_name='video_leader');") -eq 't') {
                $locked = $true
                break
            }
            Start-Sleep -Milliseconds 40
        }
        if (!$locked) { throw 'No overlapping video lock observed' }
        $first.StandardInput.WriteLine($(if ($mode -eq 'rollback') { 'ROLLBACK;' } else { 'COMMIT;' }))
        $first.StandardInput.Close()
        if (!$first.WaitForExit(5000) -or $first.ExitCode -ne 0) { throw 'First connection failed' }
        if (!$other.WaitForExit(8000)) { throw 'Follower stuck' }
        if ($publishRace) {
            $code = if ($mode -eq 'product') { 'P0V03' } else { 'P0V04' }
            if ($other.ExitCode -eq 0 -or $other.StandardError.ReadToEnd() -notmatch $code -or
                (Read-VideoResult "$actor SELECT app.read_seller_video_upload('$vid')->'video' @> jsonb_build_object('is_public',false,'product_ids','[]'::jsonb); COMMIT;") -ne 't') {
                throw "Failed to reject stale publication: $mode"
            }
        } elseif ($mode -eq 'delete') {
            if ($other.ExitCode -eq 0 -or $other.StandardError.ReadToEnd() -notmatch 'P0V02' -or
                (Read-VideoResult "$actor SELECT NOT EXISTS (SELECT FROM jsonb_array_elements(app.list_seller_videos(51,null,null)) e WHERE e->'item'->>'id'='$vid'); COMMIT;") -ne 't') {
                throw 'Delete lost to finalize'
            }
        } else {
            $expected = if ($mode -eq 'commit') { '1' } else { '2' }
            if ($other.ExitCode -ne 0 -or (Wait-VideoResult $other) -ne $expected -or
                (Read-VideoResult "$actor SELECT app.read_seller_video_upload('$vid')->'video' @> jsonb_build_object('duration_ms',$expected,'upload_status','ready','is_public',false); COMMIT;") -ne 't') {
                throw 'Unexpected finalization result'
            }
        }
        $operation = if ($publishRace) { 'publish' } else { 'finalize' }
        "$label|two connections, observed wait, $mode vs $operation|PASS"
    } finally {
        foreach ($conn in $first,$other) {
            if (!$conn.HasExited) { $conn.Kill(); $conn.WaitForExit() }
            $conn.Dispose()
        }
    }
}
