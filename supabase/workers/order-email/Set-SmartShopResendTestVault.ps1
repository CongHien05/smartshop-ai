# Run in Windows PowerShell as the ADMIN who owns the existing Test vault.
# Values are prompted interactively and stored together as one DPAPI blob.
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Security

$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
if ($identity.Name.Split('\')[-1] -ne 'ADMIN') {
    throw 'Run this script under the Windows ADMIN account that owns the Test vault.'
}
$vault = Join-Path $env:LOCALAPPDATA 'SmartShopAI\T010\fflaqgakytndxbmrhlkt-auth'
$destination = Join-Path $vault 'order-email-resend-test.dpapi'
$sidType = [Security.Principal.SecurityIdentifier]

function Confirm-PrivateItem([string]$Path, [bool]$IsDirectory) {
    $item = Get-Item -LiteralPath $Path
    $acl = Get-Acl -LiteralPath $Path
    $otherAllows = @($acl.GetAccessRules($true, $true, $sidType) | Where-Object {
        $_.AccessControlType -eq 'Allow' -and $_.IdentityReference.Value -ne $identity.User.Value
    })
    if (
        $item.PSIsContainer -ne $IsDirectory -or
        ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -or
        $acl.GetOwner($sidType).Value -ne $identity.User.Value -or
        $otherAllows.Count -ne 0 -or
        ($IsDirectory -and !$acl.AreAccessRulesProtected)
    ) {
        throw 'Vault ownership or ACL check failed.'
    }
}

function Unmask([Security.SecureString]$Value) {
    $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($Value)
    try {
        return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
    } finally {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
    }
}

Confirm-PrivateItem $vault $true
if (Test-Path -LiteralPath $destination) {
    throw 'The test record already exists. Keep it in place and handle replacements separately.'
}

$apiInput = $null
$inboxInput = $null
$inboxAgain = $null
$bytes = $null
$temporary = $null
try {
    $apiInput = Read-Host 'Resend API key with Sending access' -AsSecureString
    $inboxInput = Read-Host 'Your verified Resend account email (same as verified Buyer)' -AsSecureString
    $inboxAgain = Read-Host 'Repeat the email exactly' -AsSecureString
    $apiKey = Unmask $apiInput
    $inbox = Unmask $inboxInput
    $confirmation = Unmask $inboxAgain
    if ($apiKey -cnotmatch '\Are_[A-Za-z0-9_-]+\z' -or $apiKey.Length -le 3) {
        throw 'Invalid Resend key format.'
    }
    if ($inbox -cne $confirmation -or $inbox -cne $inbox.Trim() -or $inbox.Length -gt 254) {
        throw 'The two inbox entries must match exactly.'
    }
    try {
        $mailbox = [System.Net.Mail.MailAddress]::new($inbox)
    } catch {
        throw 'Enter a single email address without a display name.'
    }
    if ($mailbox.Address -cne $inbox -or $inbox -match '@resend\.dev$|\.(?:test|invalid|localhost|example)$') {
        throw 'Enter your real Resend account inbox.'
    }

    $record = [ordered]@{
        purpose = 'smartshop-order-email-test-one-shot'
        project_ref = 'fflaqgakytndxbmrhlkt'
        sender = 'onboarding@resend.dev'
        inbox = $inbox
        api_key = $apiKey
    }
    $bytes = [Text.Encoding]::UTF8.GetBytes(($record | ConvertTo-Json -Compress))
    $encrypted = [Security.Cryptography.ProtectedData]::Protect(
        $bytes, $null, [Security.Cryptography.DataProtectionScope]::CurrentUser
    )
    $tempPath = Join-Path $vault ('.order-email-e2e-' + [guid]::NewGuid().ToString('N') + '.dpapi')
    $stream = [IO.File]::Open($tempPath, [IO.FileMode]::CreateNew)
    $temporary = $tempPath
    try {
        $payload = [Text.Encoding]::ASCII.GetBytes([Convert]::ToBase64String($encrypted))
        $stream.Write($payload, 0, $payload.Length)
    } finally {
        $stream.Dispose()
    }
    Confirm-PrivateItem $temporary $false
    [IO.File]::Move($temporary, $destination)
    $temporary = $null
    Write-Output 'Saved order-email-resend-test.dpapi. Email and worker scheduling are unchanged.'
} finally {
    if ($bytes) { [Array]::Clear($bytes, 0, $bytes.Length) }
    if ($temporary) { Remove-Item -LiteralPath $temporary -ErrorAction SilentlyContinue }
    if ($record) { $record.Clear() }
    $apiKey = $null
    $inbox = $null
    $confirmation = $null
    $mailbox = $null
    foreach ($inputValue in @($apiInput, $inboxInput, $inboxAgain)) {
        if ($inputValue) { $inputValue.Dispose() }
    }
}
