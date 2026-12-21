$ErrorActionPreference = 'Stop'
Import-Module (Join-Path $PSHOME 'Modules\Microsoft.PowerShell.Security\Microsoft.PowerShell.Security.psd1')
Add-Type -AssemblyName System.Security
$vault = Join-Path $env:LOCALAPPDATA 'SmartShopAI\T010\fflaqgakytndxbmrhlkt-auth'
$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
$acl = Get-Acl -LiteralPath $vault
$sid = [Security.Principal.SecurityIdentifier]
if ($identity.Name.Split('\')[-1] -ne 'ADMIN' -or $acl.GetOwner($sid).Value -ne $identity.User.Value -or !$acl.AreAccessRulesProtected -or
    @($acl.GetAccessRules($true,$true,$sid) | Where-Object {$_.AccessControlType -eq 'Allow' -and $_.IdentityReference.Value -ne $identity.User.Value}).Count -or
    ((Get-Item -LiteralPath $vault).Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw 'Vault ACL mismatch' }
$destination = Join-Path $vault 's19b-buyer-e2e.dpapi'
if (Test-Path -LiteralPath $destination) { throw 'Scoped credential already exists' }
$value = Read-Host 'Password of verified Buyer ending 18 (hidden)' -AsSecureString
$pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($value)
$bytes=$null
try {
    $bytes=[Text.Encoding]::UTF8.GetBytes([Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer))
    if ($bytes.Length -lt 1) { throw 'Password required' }
    $encrypted=[Security.Cryptography.ProtectedData]::Protect($bytes,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)
    $stream=[IO.File]::Open($destination,[IO.FileMode]::CreateNew)
    try {
        $cipher=[Text.Encoding]::ASCII.GetBytes([Convert]::ToBase64String($encrypted))
        $stream.Write($cipher,0,$cipher.Length)
    } finally { $stream.Dispose() }
    'One-shot Buyer credential saved in DPAPI.'
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
    if($bytes){[Array]::Clear($bytes,0,$bytes.Length)}
    $value.Dispose()
}
