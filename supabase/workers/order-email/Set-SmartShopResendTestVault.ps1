# Run in Windows PowerShell as the ADMIN who owns the existing Test vault.
# Values are prompted interactively and stored together as one DPAPI blob.
[CmdletBinding()]
param([switch]$ReplaceInbox, [switch]$TestReplacement)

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

function Replace-EncryptedRecord([string]$Source, [string]$Destination) {
    $sourcePath = [IO.Path]::GetFullPath($Source)
    $destinationPath = [IO.Path]::GetFullPath($Destination)
    if ($sourcePath -eq $destinationPath -or
        [IO.Path]::GetDirectoryName($sourcePath) -ne [IO.Path]::GetFullPath($vault) -or
        [IO.Path]::GetDirectoryName($destinationPath) -ne [IO.Path]::GetFullPath($vault)) {
        throw 'Replacement paths must be distinct files in the approved vault.'
    }
    Confirm-PrivateItem $sourcePath $false
    Confirm-PrivateItem $destinationPath $false
    $backup = Join-Path $vault ('.order-email-backup-' + [guid]::NewGuid().ToString('N') + '.dpapi')
    if (Test-Path -LiteralPath $backup) { throw 'Unexpected backup path collision.' }
    $oldHash = (Get-FileHash -LiteralPath $destinationPath -Algorithm SHA256).Hash
    $newHash = (Get-FileHash -LiteralPath $sourcePath -Algorithm SHA256).Hash
    # Windows PowerShell 5.1 converts a null string argument to an empty path.
    # Give File.Replace an explicit backup of the old encrypted blob.
    [IO.File]::Replace($sourcePath, $destinationPath, $backup)
    Confirm-PrivateItem $destinationPath $false
    Confirm-PrivateItem $backup $false
    if ((Get-FileHash -LiteralPath $destinationPath -Algorithm SHA256).Hash -ne $newHash -or
        (Get-FileHash -LiteralPath $backup -Algorithm SHA256).Hash -ne $oldHash) {
        throw 'Encrypted replacement verification failed; preserve the backup for recovery.'
    }
    Remove-Item -LiteralPath $backup -ErrorAction Stop
}

Confirm-PrivateItem $vault $true
if ($TestReplacement) {
    if ($ReplaceInbox) { throw 'Choose test or replacement, not both.' }
    $id = [guid]::NewGuid().ToString('N')
    $dummyOld = Join-Path $vault ('.order-email-dummy-old-' + $id + '.dpapi')
    $dummyNew = Join-Path $vault ('.order-email-dummy-new-' + $id + '.dpapi')
    try {
        foreach ($entry in @(@{Path=$dummyOld;Text='dummy-old'}, @{Path=$dummyNew;Text='dummy-new'})) {
            $dummyCipher = [Security.Cryptography.ProtectedData]::Protect(
                [Text.Encoding]::UTF8.GetBytes($entry.Text), $null,
                [Security.Cryptography.DataProtectionScope]::CurrentUser
            )
            $stream = [IO.File]::Open($entry.Path, [IO.FileMode]::CreateNew)
            try { $stream.Write($dummyCipher, 0, $dummyCipher.Length) } finally { $stream.Dispose() }
        }
        Replace-EncryptedRecord $dummyNew $dummyOld
        $dummyPlain = [Security.Cryptography.ProtectedData]::Unprotect(
            [IO.File]::ReadAllBytes($dummyOld), $null,
            [Security.Cryptography.DataProtectionScope]::CurrentUser
        )
        try {
            if ([Text.Encoding]::UTF8.GetString($dummyPlain) -cne 'dummy-new') {
                throw 'Dummy DPAPI replacement mismatch.'
            }
        } finally { [Array]::Clear($dummyPlain, 0, $dummyPlain.Length) }
        Write-Output 'Dummy DPAPI replacement and ACL verification PASS. Existing record untouched.'
    } finally {
        foreach ($path in @($dummyOld, $dummyNew)) {
            if (Test-Path -LiteralPath $path) { Remove-Item -LiteralPath $path -ErrorAction Stop }
        }
    }
    return
}
if ($ReplaceInbox) {
    Confirm-PrivateItem $destination $false
} elseif (Test-Path -LiteralPath $destination) {
    throw 'The test record already exists. Keep it in place and handle replacements separately.'
}

$apiInput = $null
$inboxInput = $null
$inboxAgain = $null
$bytes = $null
$temporary = $null
try {
    if ($ReplaceInbox) {
        $previousBytes = [Security.Cryptography.ProtectedData]::Unprotect(
            [Convert]::FromBase64String([IO.File]::ReadAllText($destination)), $null,
            [Security.Cryptography.DataProtectionScope]::CurrentUser
        )
        try {
            $previous = [Text.Encoding]::UTF8.GetString($previousBytes) | ConvertFrom-Json
        } finally {
            [Array]::Clear($previousBytes, 0, $previousBytes.Length)
        }
        if ($previous.purpose -cne 'smartshop-order-email-test-one-shot' -or
            $previous.project_ref -cne 'fflaqgakytndxbmrhlkt' -or
            $previous.sender -cne 'onboarding@resend.dev' -or
            $previous.inbox -cnotmatch '13@gmail\.com$') {
            throw 'Existing record does not match the approved inbox replacement scope.'
        }
        $apiKey = $previous.api_key
    } else {
        $apiInput = Read-Host 'Resend API key with Sending access' -AsSecureString
        $apiKey = Unmask $apiInput
    }
    $inboxInput = Read-Host 'Your verified Resend account email (same as verified Buyer)' -AsSecureString
    $inboxAgain = Read-Host 'Repeat the email exactly' -AsSecureString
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
    if ($ReplaceInbox -and $inbox -cnotmatch '18@gmail\.com$') {
        throw 'The approved replacement inbox must end in 18@gmail.com.'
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
    if ($ReplaceInbox) {
        Replace-EncryptedRecord $temporary $destination
    } else {
        [IO.File]::Move($temporary, $destination)
    }
    $temporary = $null
    Write-Output 'Saved order-email-resend-test.dpapi. Email and worker scheduling are unchanged.'
} finally {
    if ($bytes) { [Array]::Clear($bytes, 0, $bytes.Length) }
    if ($temporary) { Remove-Item -LiteralPath $temporary -ErrorAction SilentlyContinue }
    if ($record) { $record.Clear() }
    $apiKey = $null
    $previous = $null
    $inbox = $null
    $confirmation = $null
    $mailbox = $null
    foreach ($inputValue in @($apiInput, $inboxInput, $inboxAgain)) {
        if ($inputValue) { $inputValue.Dispose() }
    }
}
