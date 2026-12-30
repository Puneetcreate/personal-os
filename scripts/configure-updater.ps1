$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $projectRoot
$keyDirectory = Join-Path $env:USERPROFILE '.tauri'
$keyPath = Join-Path $keyDirectory 'personal-os.key'
$publicKeyPath = "$keyPath.pub"
New-Item -ItemType Directory -Force -Path $keyDirectory | Out-Null

if (-not (Test-Path $keyPath) -or -not (Test-Path $publicKeyPath)) {
    Write-Host 'Creating the Personal OS updater signing key...' -ForegroundColor Cyan
    Write-Host 'Choose a strong password and save it somewhere safe. You will need it for GitHub Actions.' -ForegroundColor Yellow
    & npm run tauri signer generate -- -w $keyPath
    if ($LASTEXITCODE -ne 0) { throw 'Tauri could not create the signing key. Check npm/Rust and try again.' }
} else {
    Write-Host 'Existing Personal OS signing key found; it will be reused.' -ForegroundColor Green
}
if (-not (Test-Path $publicKeyPath)) { throw "Public key not found at $publicKeyPath" }
$publicKey = (Get-Content -Raw $publicKeyPath).Trim()
if ([string]::IsNullOrWhiteSpace($publicKey)) { throw 'Public key file is empty.' }

Write-Host ''
Write-Host 'Enter the GitHub repository that will host Personal OS releases.' -ForegroundColor Cyan
Write-Host 'Example: puneetgupta / personal-os' -ForegroundColor Gray
$owner = Read-Host 'GitHub username or organisation'
$repo = Read-Host 'Repository name'
if ([string]::IsNullOrWhiteSpace($owner) -or [string]::IsNullOrWhiteSpace($repo)) { throw 'GitHub owner and repository name are required.' }
$owner = $owner.Trim()
$repo = $repo.Trim()
if ($owner -match '[^A-Za-z0-9-]' -or $repo -match '[^A-Za-z0-9_.-]') { throw 'The GitHub owner or repository name contains unsupported characters.' }

$configPath = Join-Path $projectRoot 'src-tauri\tauri.conf.json'
$config = Get-Content -Raw $configPath | ConvertFrom-Json
$config.plugins.updater.pubkey = $publicKey
$config.plugins.updater.endpoints = @("https://github.com/$owner/$repo/releases/latest/download/latest.json")
$config.bundle.createUpdaterArtifacts = $true
$config | ConvertTo-Json -Depth 100 | Set-Content -Encoding UTF8 $configPath

Write-Host ''
Write-Host 'Updater endpoint configured:' -ForegroundColor Green
Write-Host "https://github.com/$owner/$repo/releases/latest/download/latest.json"
Write-Host ''
Write-Host 'PRIVATE KEY LOCATION (keep private):' -ForegroundColor Yellow
Write-Host $keyPath
Write-Host ''
Write-Host 'PUBLIC KEY (already inserted into tauri.conf.json):' -ForegroundColor Cyan
Write-Host $publicKey
Write-Host ''
Write-Host 'IMPORTANT: Add these two GitHub repository Actions secrets:' -ForegroundColor Yellow
Write-Host '1. TAURI_SIGNING_PRIVATE_KEY = full contents of the private .key file (not the .pub file)'
Write-Host '2. TAURI_SIGNING_PRIVATE_KEY_PASSWORD = the password you chose when creating the key'
Write-Host 'Never put the private key in the repository or send it in a chat.'
Write-Host ''
Write-Host 'The simple GitHub Releases update feed requires a public repository. Your app data remains local.' -ForegroundColor Yellow
