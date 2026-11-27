# AIPCO setup cho Windows – chạy 1 lệnh (R-ENV-6). Do AIPCO sinh – không sửa.
#   powershell -ExecutionPolicy Bypass -File scripts/setup.ps1
#   Tùy chọn: -SkipClaude (không cài Claude Code)  -SkipDocker (không bật database)
# Tương thích Windows PowerShell 5.1 và PowerShell 7.
param([switch]$SkipClaude, [switch]$SkipDocker)

# 'Continue': PS 5.1 coi stderr của lệnh ngoài (docker, npm, git) là lỗi dừng script nếu dùng 'Stop'
$ErrorActionPreference = 'Continue'
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch {}
Set-Location (Split-Path -Parent $PSScriptRoot)

$cfg = Get-Content 'scripts/doctor.config.json' -Raw | ConvertFrom-Json
$NodeMajor = [string]$cfg.node
$Problems = New-Object System.Collections.ArrayList
$PathChanged = $false

function Step($n, $text) { Write-Host "`n[$n] $text" -ForegroundColor Cyan }
function Ok($text) { Write-Host "  OK  $text" -ForegroundColor Green }
function Info($text) { Write-Host "  ..  $text" }
function Bad($text, $fix) { [void]$Problems.Add($text); Write-Host "  !!  $text" -ForegroundColor Red; Write-Host "      -> $fix" -ForegroundColor Yellow }
function Has($cmd) { return [bool](Get-Command $cmd -ErrorAction SilentlyContinue) }
function Refresh-Path {
  # Nạp lại PATH ngay trong cửa sổ này (khắc phục lỗi "terminal giữ PATH cũ")
  $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
}
function Add-UserPath($dir) {
  $userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
  if (-not $userPath) { $userPath = '' }
  if (($userPath -split ';') -notcontains $dir) {
    [Environment]::SetEnvironmentVariable('Path', ($userPath.TrimEnd(';') + ';' + $dir), 'User')
    $script:PathChanged = $true
  }
  # Ghi thêm vào profile để terminal mở từ VS Code cũ vẫn thấy
  if (-not (Test-Path $PROFILE)) { New-Item -ItemType File -Path $PROFILE -Force | Out-Null }
  if (-not (Select-String -Path $PROFILE -SimpleMatch $dir -Quiet)) { Add-Content $PROFILE "`n`$env:Path += ';$dir'" }
  Refresh-Path
}
function Is-NonAscii($s) { return ($s -match '[^\x20-\x7E]') }

Write-Host "AIPCO setup – chuẩn bị môi trường (Node $NodeMajor, Docker, Claude Code, Playwright)" -ForegroundColor White
Refresh-Path

# ---------------------------------------------------------------- 1. Node
Step 1 "Node.js $NodeMajor"
$current = if (Has 'node') { (node -v) -replace '^v', '' } else { '' }
if ($current -and $current.Split('.')[0] -eq $NodeMajor) {
  Ok "Node $current"
} elseif (Has 'nvm') {
  Info "Dùng nvm-windows để cài Node $NodeMajor"
  nvm install $NodeMajor | Out-Host
  $ver = (nvm list | Select-String "\b$NodeMajor\.\d+\.\d+" | Select-Object -First 1).Matches.Value
  if ($ver) { nvm use $ver | Out-Host }
  Refresh-Path
  if (((node -v) -replace '^v', '').Split('.')[0] -eq $NodeMajor) { Ok "Node $(node -v)" } else { Bad "nvm chưa chuyển được sang Node $NodeMajor" "Mở PowerShell bằng quyền Administrator rồi chạy: nvm use $ver" }
} else {
  Info "Tải Node $NodeMajor bản mới nhất từ nodejs.org (cần xác nhận quyền Administrator)"
  $msi = $null
  try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    $index = Invoke-RestMethod 'https://nodejs.org/dist/index.json' -ErrorAction Stop
    $v = ($index | Where-Object { $_.version -like "v$NodeMajor.*" } | Select-Object -First 1).version
    $msi = Join-Path $env:TEMP "node-$v-x64.msi"
    Invoke-WebRequest "https://nodejs.org/dist/$v/node-$v-x64.msi" -OutFile $msi -UseBasicParsing -ErrorAction Stop
    Start-Process msiexec.exe -Verb RunAs -Wait -ArgumentList "/i `"$msi`" /qn" -ErrorAction Stop
  } catch { Info "Lỗi tải/cài: $($_.Exception.Message)" }
  Refresh-Path
  if ((Has 'node') -and ((node -v) -replace '^v', '').Split('.')[0] -eq $NodeMajor) { Ok "Đã cài Node $(node -v)" }
  else { Bad "Chưa cài được Node $NodeMajor" "Cài tay file $msi rồi mở terminal mới và chạy lại script" }
}

# ---------------------------------------------------------------- 2. Git
Step 2 'Git'
if (Has 'git') { Ok (git --version) }
elseif (Has 'winget') {
  Info 'Cài Git bằng winget'
  winget install --id Git.Git -e --silent --accept-package-agreements --accept-source-agreements | Out-Host
  Refresh-Path
  if (Has 'git') { Ok (git --version) } else { Bad 'Chưa cài được Git' 'Tải ở https://git-scm.com/downloads/win rồi chạy lại script' }
} else { Bad 'Chưa có Git' 'Tải ở https://git-scm.com/downloads/win rồi chạy lại script' }
if ((Has 'git') -and -not (Test-Path '.git')) {
  git init -q; git add -A; git -c user.name='AIPCO' -c user.email='aipco@local' commit -q -m 'chore: gói ngữ cảnh AIPCO (baseline)' 2>$null
  Ok 'Đã tạo git repo + commit baseline'
}

# ---------------------------------------------------------------- 3. Đường dẫn có dấu
Step 3 'Đường dẫn & cache'
$cacheRoot = Join-Path ([IO.Path]::GetPathRoot((Get-Location).Path)) 'dev-cache'
if (Is-NonAscii $env:USERPROFILE) {
  Info "Thư mục người dùng có dấu ($env:USERPROFILE) → chuyển cache sang $cacheRoot"
  New-Item -ItemType Directory -Force -Path $cacheRoot | Out-Null
  npm config set cache (Join-Path $cacheRoot 'npm') --global 2>$null
  [Environment]::SetEnvironmentVariable('PLAYWRIGHT_BROWSERS_PATH', (Join-Path $cacheRoot 'ms-playwright'), 'User')
  $env:PLAYWRIGHT_BROWSERS_PATH = Join-Path $cacheRoot 'ms-playwright'
  Ok 'Cache npm/Playwright đặt ở đường dẫn không dấu'
} else { Ok 'Thư mục người dùng không dấu' }
if (Is-NonAscii (Get-Location).Path) { Bad "Thư mục dự án có dấu: $((Get-Location).Path)" 'Chuyển dự án sang đường dẫn không dấu, ví dụ D:\projects\ten-du-an' }

# ---------------------------------------------------------------- 4. Claude Code
Step 4 'Claude Code'
if ($SkipClaude) { Info 'Bỏ qua (-SkipClaude)' }
else {
  # Gỡ bản npm cũ (hay lỗi "not a valid application for this OS platform")
  if ((Has 'npm') -and ((npm ls -g --depth=0 2>$null) -match '@anthropic-ai/claude-code')) {
    Info 'Gỡ bản Claude Code cài bằng npm (đã cũ)'
    npm uninstall -g @anthropic-ai/claude-code | Out-Null
    Remove-Item "$env:APPDATA\npm\claude.ps1", "$env:APPDATA\npm\claude.cmd", "$env:APPDATA\npm\claude" -ErrorAction SilentlyContinue
  }
  $exe = Join-Path $env:USERPROFILE '.local\bin\claude.exe'
  if (-not (Test-Path $exe)) {
    Info 'Cài Claude Code bằng trình cài chính thức'
    try { Invoke-RestMethod 'https://claude.ai/install.ps1' -ErrorAction Stop | Invoke-Expression } catch { Info "Lỗi cài Claude Code: $($_.Exception.Message)" }
  }
  if (Test-Path $exe) {
    $bin = Join-Path $env:USERPROFILE '.local\bin'
    if ((Is-NonAscii $bin) -or ($bin -match '\s')) {
      $alias = 'C:\tools\claude-bin'
      if (-not (Test-Path $alias)) { New-Item -ItemType Directory -Force -Path 'C:\tools' | Out-Null; New-Item -ItemType Junction -Path $alias -Target $bin | Out-Null }
      $bin = $alias
    }
    Add-UserPath $bin
    if (Has 'claude') { Ok "Claude Code $(claude --version)" } else { Bad 'Claude Code đã cài nhưng chưa gọi được' "Mở terminal MỚI (VS Code: File → Exit rồi mở lại) và gõ: claude --version" }
  } else { Bad 'Chưa cài được Claude Code' 'Chạy: irm https://claude.ai/install.ps1 | iex' }
}

# ---------------------------------------------------------------- 5. Thư viện + trình duyệt test
Step 5 'Thư viện dự án + trình duyệt Playwright'
if (-not (Test-Path '.env')) { Copy-Item '.env.example' '.env'; Ok 'Đã tạo .env' } else { Ok '.env tồn tại' }
if (Has 'npm') {
  npm install --no-audit --no-fund | Out-Host
  if ($LASTEXITCODE -eq 0) { Ok 'npm install' } else { Bad 'npm install lỗi' 'Xem log ở trên; thử: npm cache clean --force rồi chạy lại' }
  npx playwright install chromium | Out-Host
  if ($LASTEXITCODE -eq 0) { Ok 'Chromium cho Playwright' } else { Bad 'Chưa tải được Chromium' 'Kiểm tra mạng/proxy rồi chạy: npx playwright install chromium' }
} else { Bad 'Không có npm' 'Cài Node ở bước 1 trước' }

# ---------------------------------------------------------------- 6. Docker + database
Step 6 'Docker + database'
if ($SkipDocker) { Info 'Bỏ qua (-SkipDocker)' }
else {
  # Docker Desktop đã cài nhưng chưa vào PATH (hay gặp ở Git Bash / terminal của Agent)
  # Docker Desktop cài cho máy (Program Files) hoặc cho riêng người dùng (AppData) – tìm qua registry
  $loc = (Get-ItemProperty HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*, HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\* -ErrorAction SilentlyContinue | Where-Object DisplayName -eq 'Docker Desktop' | Select-Object -First 1).InstallLocation
  if (-not $loc) { $loc = Join-Path $env:ProgramFiles 'Docker\Docker' }
  $dockerBin = Join-Path $loc 'resources\bin'
  if (-not (Has 'docker') -and (Test-Path (Join-Path $dockerBin 'docker.exe'))) {
    if ((Is-NonAscii $dockerBin) -or ($dockerBin -match '\s')) {
      # Đường dẫn có dấu/dấu cách → tạo lối tắt không dấu
      if (-not (Test-Path 'C:\tools\docker-bin')) { New-Item -ItemType Directory -Force -Path 'C:\tools' | Out-Null; New-Item -ItemType Junction -Path 'C:\tools\docker-bin' -Target $dockerBin | Out-Null }
      $dockerBin = 'C:\tools\docker-bin'
    }
    Add-UserPath $dockerBin; Info "Đã thêm $dockerBin vào PATH"
  }
  $dd = Join-Path $loc 'Docker Desktop.exe'
}
if ($SkipDocker) { }
elseif (-not (Has 'docker')) { Bad 'Chưa cài Docker Desktop' 'Tải ở https://www.docker.com/products/docker-desktop/ rồi chạy lại script' }
else {
  docker info *> $null
  if ($LASTEXITCODE -ne 0) {
    if (Test-Path $dd) { Info 'Mở Docker Desktop và chờ khởi động…'; Start-Process $dd }
    for ($i = 0; $i -lt 60; $i++) { Start-Sleep 3; docker info *> $null; if ($LASTEXITCODE -eq 0) { break } }
  }
  docker info *> $null
  if ($LASTEXITCODE -eq 0) { npm run db:up | Out-Host; if ($LASTEXITCODE -eq 0) { Ok 'Database đã bật' } else { Bad 'Chưa bật được database' 'docker compose logs db' } }
  else { Bad 'Docker chưa chạy' 'Mở Docker Desktop, chờ biểu tượng cá voi đứng yên rồi chạy lại script' }
}

# ---------------------------------------------------------------- 7. Doctor
Step 7 'Kiểm tra cuối (doctor)'
if (Has 'node') {
  node scripts/doctor.mjs
  if ($LASTEXITCODE -ne 0 -and $Problems.Count -eq 0) { [void]$Problems.Add('doctor') }
}

Write-Host ''
if ($Problems.Count -gt 0) {
  Write-Host 'Còn vấn đề – sửa theo các dòng "->" ở trên rồi chạy lại script.' -ForegroundColor Red
  exit 1
}
Write-Host 'Sẵn sàng!' -ForegroundColor Green
if ($PathChanged) { Write-Host 'PATH vừa được cập nhật: các terminal/VS Code đang mở cần mở lại mới gọi được "claude".' -ForegroundColor Yellow }
Write-Host 'Tiếp theo:  claude   rồi gõ:  Đọc PROMPT.md và thực hiện đúng theo đó.'
