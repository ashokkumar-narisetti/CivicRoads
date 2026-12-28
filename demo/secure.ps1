param([string]$Action, [string]$Project)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Security
$folder = Join-Path $env:LOCALAPPDATA 'CivicRoads\Private'
if ($Project) {
  if ($Project -cnotmatch '^[a-z]{20}::CreateDirectory($folder)
$file = Join-Path $folder 'demo.dpapi'
if ($Action -eq 'save') {
  $raw = [Console]::In.ReadToEnd()
  $bytes = [Security.Cryptography.ProtectedData]::Protect([Text.Encoding]::UTF8.GetBytes($raw),$null,'CurrentUser')
  [IO.File]::WriteAllBytes("$file.new",$bytes)
  if ([IO.File]::Exists($file)) { [IO.File]::Replace("$file.new",$file,"$file.bak") }
  else { [IO.File]::Move("$file.new",$file) }
} else {
  $raw = [Text.Encoding]::UTF8.GetString([Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($file),$null,'CurrentUser'))
  if ($Action -eq 'load' -and [Console]::IsOutputRedirected) { [Console]::Out.Write($raw) }
  elseif ($Action -eq 'unlock') {
    Set-Clipboard -Value ($raw | ConvertFrom-Json).pdf
    Write-Host 'Unlock key copied. Paste into the PDF reader and clear your clipboard.'
  }
}
) { throw 'Invalid project' }
  $folder = Join-Path $env:LOCALAPPDATA "CivicRoads\Cloud\$Project\Private"
}
[void][System.IO.Directory]::CreateDirectory($folder)
$file = Join-Path $folder 'demo.dpapi'
if ($Action -eq 'save') {
  $raw = [Console]::In.ReadToEnd()
  $bytes = [Security.Cryptography.ProtectedData]::Protect([Text.Encoding]::UTF8.GetBytes($raw),$null,'CurrentUser')
  [IO.File]::WriteAllBytes("$file.new",$bytes)
  if ([IO.File]::Exists($file)) { [IO.File]::Replace("$file.new",$file,"$file.bak") }
  else { [IO.File]::Move("$file.new",$file) }
} else {
  $raw = [Text.Encoding]::UTF8.GetString([Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($file),$null,'CurrentUser'))
  if ($Action -eq 'load' -and [Console]::IsOutputRedirected) { [Console]::Out.Write($raw) }
  elseif ($Action -eq 'unlock') {
    Set-Clipboard -Value ($raw | ConvertFrom-Json).pdf
    Write-Host 'Unlock key copied. Paste into the PDF reader and clear your clipboard.'
  }
}
