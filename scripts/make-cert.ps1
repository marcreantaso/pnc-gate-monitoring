# Generates a self-signed HTTPS certificate for local development so mobile
# browsers (which require a secure context for camera access) can open the
# dev server over the LAN. Output goes to gate-frontend/certs/ (gitignored).
#
# Usage: powershell -ExecutionPolicy Bypass -File scripts/make-cert.ps1

$ErrorActionPreference = 'Stop'

$repoRoot = Split-Path -Parent $PSScriptRoot
$certDir = Join-Path $repoRoot 'gate-frontend\certs'
New-Item -ItemType Directory -Path $certDir -Force | Out-Null

$openssl = $null
foreach ($candidate in @(
    'C:\xampp\apache\bin\openssl.exe',
    'C:\Program Files\Git\mingw64\bin\openssl.exe'
)) {
    if (Test-Path $candidate) { $openssl = $candidate; break }
}
if (-not $openssl) {
    $cmd = Get-Command openssl -ErrorAction SilentlyContinue
    if ($cmd) { $openssl = $cmd.Source }
}
if (-not $openssl) { throw 'openssl not found. Install OpenSSL or Git for Windows.' }

$sanParts = @('DNS:localhost', 'IP:127.0.0.1', "DNS:$env:COMPUTERNAME")
$ips = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object { $_.IPAddress -notmatch '^(127\.|169\.254\.)' } |
    Select-Object -ExpandProperty IPAddress -Unique
foreach ($ip in $ips) { $sanParts += "IP:$ip" }
$san = 'subjectAltName=' + ($sanParts -join ',')

$certPath = Join-Path $certDir 'dev-cert.pem'
$keyPath = Join-Path $certDir 'dev-key.pem'

# XAMPP's openssl is built with a hard-coded C:\Apache24 config path, so
# point it at the config that actually ships with XAMPP.
$configFile = 'C:\xampp\apache\conf\openssl.cnf'
if (-not (Test-Path $configFile)) { $configFile = $null }

$opensslArgs = @('req', '-x509', '-newkey', 'rsa:2048', '-sha256', '-days', '825', '-nodes',
    '-keyout', $keyPath, '-out', $certPath,
    '-subj', '/CN=OJT Gate Access Dev',
    '-addext', $san)
if ($configFile) { $opensslArgs += @('-config', $configFile) }

& $openssl @opensslArgs

if ($LASTEXITCODE -ne 0) { throw "openssl failed with exit code $LASTEXITCODE" }

# Same certificate with a .crt name - this is the file to install on phones.
Copy-Item $certPath (Join-Path $certDir 'dev-cert.crt') -Force

Write-Host ''
Write-Host "Certificate written to $certDir"
Write-Host "  SAN: $san"
Write-Host ''
Write-Host 'Phone setup (one time):'
Write-Host '  1. Copy gate-frontend/certs/dev-cert.crt to the phone.'
Write-Host '  2. Android: Settings > Security > Install a certificate > CA certificate.'
Write-Host '     iPhone: open the file, install the profile, then Settings > General >'
Write-Host '     About > Certificate Trust Settings > enable full trust.'
Write-Host '  3. Open https://<your-ip>:5173 and accept the certificate if prompted.'
