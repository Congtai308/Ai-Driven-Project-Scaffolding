/**
 * Deploy lên VPS (S2-151): soạn sẵn file cấu hình, script cài trên máy chủ và script gửi chạy trên máy người dùng.
 * Mật khẩu máy chủ do người dùng gõ thẳng cho ssh trong cửa sổ terminal, AIPSO không đọc và không lưu. Không gọi AI.
 */
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { DOCKERFILE, DOCKERIGNORE, LOG_LIMIT, NGINX } from './deploy';

export interface VpsFiles {
  /** Thư mục người dùng mở xem: dua-len-mang, nằm ngoài mã web để không bị đẩy lên GitHub. */
  folder: string;
  env: string;
  script: string;
  /** Phần đi kèm do AIPSO tự chép, trong .aipso/deploy/vps/. */
  bundle: string;
  /** Script PowerShell chạy trong terminal của VS Code. */
  send: string;
}

const secret = () => randomBytes(16).toString('hex');
const slugOf = (dir: string) =>
  basename(dir).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'web';
const psq = (s: string) => `'${s.replace(/'/g, "''")}'`;

const SCRIPT = `#!/bin/sh
# Do AIPSO sinh. Chạy trên máy chủ: cài Docker nếu thiếu, đóng gói và bật web kèm HTTPS.
set -e
cd "$(dirname "$0")"
sed -i '1s/^\\xEF\\xBB\\xBF//; s/\\r$//' cau-hinh.env app.env
chmod 600 cau-hinh.env app.env
command -v docker >/dev/null 2>&1 || curl -fsSL https://get.docker.com | sh
rm -rf ma-nguon && mkdir ma-nguon && tar -xzf ma-nguon.tar.gz -C ma-nguon
docker compose --env-file cau-hinh.env up -d --build
echo "Xong. Chờ một phút rồi mở https://$(grep '^TEN_MIEN=' cau-hinh.env | cut -d= -f2)"
`;

const compose = (dir: string) => `# Do AIPSO sinh. Trên máy chủ: docker compose --env-file cau-hinh.env up -d --build
name: aipso-${slugOf(dir)}
${LOG_LIMIT}services:
  db:
    logging: *log
    image: postgres:16.4
    environment: { POSTGRES_USER: app, POSTGRES_PASSWORD: "\${DB_PASSWORD}", POSTGRES_DB: app }
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U app"]
      interval: 3s
      timeout: 3s
      retries: 40
    volumes: [dbdata:/var/lib/postgresql/data]
    restart: unless-stopped
  backend:
    logging: *log
    build: { context: ./ma-nguon, dockerfile: ../Dockerfile, target: backend }
    env_file: [app.env, cau-hinh.env]
    environment:
      DATABASE_URL: "postgresql://app:\${DB_PASSWORD}@db:5432/app?schema=public" # secret-scan:allow (biến của docker compose, không phải mật khẩu)
      PORT: "4000"
      CORS_ORIGIN: "https://\${TEN_MIEN}"
      SITE_URL: "https://\${TEN_MIEN}"
    depends_on:
      db: { condition: service_healthy }
    volumes: [uploads:/app/backend/uploads]
    restart: unless-stopped
  web:
    logging: *log
    build: { context: ./ma-nguon, dockerfile: ../Dockerfile, target: web }
    volumes: ["./nginx.conf:/etc/nginx/conf.d/default.conf:ro"]
    depends_on: [backend]
    restart: unless-stopped
  # Sao lưu cơ sở dữ liệu mỗi ngày vào /root/aipso/sao-luu, giữ 7 ngày. Khôi phục: pg_restore -c -d app <file>.
  backup:
    logging: *log
    image: postgres:16.4
    environment: { PGPASSWORD: "\${DB_PASSWORD}" }
    volumes: ["./sao-luu:/sao-luu"]
    entrypoint: ["sh", "-c"]
    command: ['while true; do sleep 60; pg_dump -h db -U app -d app -Fc -f /sao-luu/$$(date +%F).dump && find /sao-luu -name "*.dump" -mtime +7 -delete; sleep 86340; done']
    depends_on:
      db: { condition: service_healthy }
    restart: unless-stopped
  https:
    image: caddy:2.10-alpine
    command: caddy reverse-proxy --from \${TEN_MIEN} --to web:80
    ports: ["80:80", "443:443"]
    volumes: [caddydata:/data]
    depends_on: [web]
    restart: unless-stopped
volumes:
  dbdata: {}
  uploads: {}
  caddydata: {}
`;

const EXCLUDE = ['node_modules', 'dist', '.git', '.aipso', '.env', 'dua-len-mang', '.metrics', 'uploads', 'test-results', 'acceptance-report'];

const send = (o: { khung: string; env: string; script: string; bundle: string }) => `# Do AIPSO sinh khi bấm Deploy lên VPS.
$ErrorActionPreference = 'Stop'
$env_file = ${psq(o.env)}
function Read-Setting($name) { foreach ($l in Get-Content -LiteralPath $env_file -Encoding UTF8) { if ($l -match "^$name=(.*)$") { return $Matches[1].Trim() } } return '' }
function Save-Setting($name, $value) { $lines = (Get-Content -LiteralPath $env_file -Encoding UTF8) -replace "^$name=.*$", "$name=$value"; [IO.File]::WriteAllLines($env_file, $lines) }
function Get-Value($name, $question) {
  $v = Read-Setting $name
  if (-not $v) { $v = (Read-Host $question).Trim() }
  if ($v -notmatch '^[A-Za-z0-9.\\-]+$') { throw "Giá trị '$v' không hợp lệ cho $name. Chỉ gồm chữ, số, dấu chấm và gạch ngang." }
  Save-Setting $name $v
  return $v
}
try {
  $ip = Get-Value 'IP' 'Địa chỉ IP máy chủ'
  $domain = Get-Value 'TEN_MIEN' 'Tên miền (ví dụ nhakhoa.vn)'
  $stage = Join-Path $env:TEMP 'aipso-vps'
  if (Test-Path $stage) { Remove-Item -Recurse -Force $stage }
  $out = Join-Path $stage 'aipso'
  New-Item -ItemType Directory $out -Force | Out-Null
  Write-Host 'Đang gói mã web...'
  # tar có sẵn của Windows (tar của Git hiểu "D:" là tên máy chủ) không nhận tham số có dấu tiếng Việt: đứng tại thư mục rồi dùng tên không dấu.
  Set-Location -LiteralPath ${psq(o.khung)}
  & "$env:SystemRoot\\System32\\tar.exe" -czf aipso-vps.tar.gz --exclude=aipso-vps.tar.gz ${EXCLUDE.map((x) => `--exclude=${x}`).join(' ')} .
  if ($LASTEXITCODE) { throw 'Không gói được mã web.' }
  Move-Item -LiteralPath aipso-vps.tar.gz -Destination (Join-Path $out 'ma-nguon.tar.gz')
  Copy-Item -LiteralPath $env_file, ${psq(o.script)} -Destination $out
  Copy-Item -Path (Join-Path ${psq(o.bundle)} '*') -Destination $out -Exclude 'gui.ps1'
  Write-Host ''
  Write-Host 'Gõ mật khẩu máy chủ khi được hỏi (hỏi 2 lần, gõ không hiện chữ là bình thường).'
  Set-Location -LiteralPath $stage
  scp -o StrictHostKeyChecking=accept-new -r aipso "root@\${ip}:/root/"
  if ($LASTEXITCODE) { throw 'Không gửi được file lên máy chủ: kiểm tra IP và mật khẩu.' }
  ssh "root@$ip" 'sh /root/aipso/cai-dat.sh'
  if ($LASTEXITCODE) { throw 'Máy chủ báo lỗi khi cài: xem dòng phía trên.' }
  Write-Host ''
  Write-Host "Xong. Mở https://$domain" -ForegroundColor Green
} catch {
  Write-Host $_.Exception.Message -ForegroundColor Red
} finally {
  Set-Location $env:SystemRoot
  if ($stage -and (Test-Path $stage)) { Remove-Item -Recurse -Force $stage }
}
`;

/** Ghi các file; cau-hinh.env đã có thì giữ nguyên (đổi mật khẩu là mất đường vào cơ sở dữ liệu trên máy chủ). */
export function prepareVps(o: { dir: string; khung: string }): VpsFiles {
  if (!existsSync(join(o.khung, 'package.json'))) throw new Error('Chưa thấy mã web trong dự án: dựng khung và build trước khi Deploy.');
  const folder = join(o.dir, 'dua-len-mang');
  const bundle = join(o.dir, '.aipso', 'deploy', 'vps');
  const r: VpsFiles = { folder, env: join(folder, 'cau-hinh.env'), script: join(folder, 'cai-dat.sh'), bundle, send: join(bundle, 'gui.ps1') };
  mkdirSync(folder, { recursive: true });
  mkdirSync(bundle, { recursive: true });
  const example = join(o.khung, '.env.example');
  const local = existsSync(join(o.khung, '.env')) ? join(o.khung, '.env') : example;
  writeFileSync(join(folder, '.gitignore'), '*\n');
  if (!existsSync(r.env)) {
    const keys = existsSync(example) ? [...readFileSync(example, 'utf8').matchAll(/^([A-Z0-9_]*(?:SECRET|_KEY))=/gm)].map((m) => m[1]!) : [];
    writeFileSync(r.env, ['# Cấu hình bản trên máy chủ. Giữ file này: mất mật khẩu cơ sở dữ liệu là không mở lại được dữ liệu.', 'IP=', 'TEN_MIEN=', `DB_PASSWORD=${secret()}`, ...keys.map((k) => `${k}=${secret()}`), ''].join('\n'));
  }
  writeFileSync(r.script, SCRIPT);
  const put = (name: string, text: string) => writeFileSync(join(bundle, name), text, 'utf8');
  put('Dockerfile', DOCKERFILE);
  put('Dockerfile.dockerignore', DOCKERIGNORE);
  put('nginx.conf', NGINX);
  put('docker-compose.yml', compose(o.dir));
  put('app.env', existsSync(local) ? readFileSync(local, 'utf8') : '');
  put('gui.ps1', `\uFEFF${send({ khung: o.khung, env: r.env, script: r.script, bundle })}`);
  return r;
}
