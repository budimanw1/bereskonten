#Requires -RunAsAdministrator
$ErrorActionPreference = 'Stop'
Add-WindowsCapability -Online -Name OpenSSH.Server~~~~0.0.1.0
Start-Service sshd
Set-Service sshd -StartupType Automatic
$key = 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIF5pRbu+EJ25k2gUN5xTgl6rtCelTCQgvQ8x1f7oONDE hatch'
$path = 'C:\ProgramData\ssh\administrators_authorized_keys'
if (!(Test-Path $path) -or !(Select-String -Path $path -SimpleMatch $key -Quiet)) { Add-Content -Path $path -Value $key }
icacls $path /inheritance:r /grant 'Administrators:F' /grant 'SYSTEM:F'
Restart-Service sshd
Write-Host 'OpenSSH siap.'
