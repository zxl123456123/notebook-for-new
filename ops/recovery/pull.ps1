[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$HostAlias,
    [Parameter(Mandatory)][string]$RemoteRoot,
    [Parameter(Mandatory)][string]$BatchId,
    [Parameter(Mandatory)][string]$Destination,
    [string]$SshConfig
)
$ErrorActionPreference = 'Stop'
$destinationPath = [IO.Path]::GetFullPath($Destination)
if ($destinationPath -ne $Destination -or $destinationPath -notmatch '^[A-Za-z]:\\.+') {
    throw 'Use an existing private absolute directory on a local drive.'
}
$dir = Get-Item -LiteralPath $destinationPath
if (-not $dir.PSIsContainer) { throw 'Destination must be a directory.' }
for ($ancestor = $dir; $null -ne $ancestor; $ancestor = $ancestor.Parent) {
    if ($ancestor.Attributes -band [IO.FileAttributes]::ReparsePoint) {
        throw 'A reparse point exists in the destination path.'
    }
    if (Test-Path -LiteralPath (Join-Path $ancestor.FullName '.git')) {
        throw 'Choose a directory outside Git.'
    }
}
$allowed = @(
    [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
    'S-1-5-18'
    'S-1-5-32-544'
)
$security = Get-Acl -LiteralPath $destinationPath
if ($security.GetOwner([Security.Principal.SecurityIdentifier]).Value -notin $allowed) {
    throw 'The backup directory owner must be the operator, Administrators, or SYSTEM.'
}
foreach ($rule in $security.GetAccessRules($true, $true, [Security.Principal.SecurityIdentifier])) {
    if ($rule.AccessControlType -eq 'Allow' -and $rule.IdentityReference.Value -notin $allowed) {
        throw 'Restrict the backup directory ACL to the operator, Administrators, and SYSTEM.'
    }
}
$sshArgs = @()
if ($SshConfig) { $sshArgs = @('--ssh-config', (Resolve-Path -LiteralPath $SshConfig).Path) }
& python -B (Join-Path $PSScriptRoot 'batch.py') pull $HostAlias $RemoteRoot $BatchId $destinationPath @sshArgs
exit $LASTEXITCODE
