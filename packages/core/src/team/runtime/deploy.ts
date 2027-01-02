/**
 * Deploy bản chạy thật trên máy (S2-145): đóng gói frontend (nginx), backend, PostgreSQL bằng Docker Compose. Tệp sinh ra
 * nằm ở .aipso/deploy/, không đụng mã và git của web, nên dự án đã build trước đây cũng dùng được. Bằng code, không gọi AI.
 */
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, symlinkSync, unlinkSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, relative } from 'node:path';
import type { Shell } from './shell';

const FIRST_PORT = 8080;
const TUNNEL_IMAGE = 'cloudflare/cloudflared:2026.11.0';
const BUILD_TIMEOUT = 30 * 60_000;

export interface DeployOptions {
  /** Thư mục dự án (chứa .aipso/). */
  dir: string;
  /** Thư mục khung (mã web). */
  khung: string;
  shell: Shell;
  progress?: (note: string) => void;
  signal?: AbortSignal;
  /** Chờ giữa hai lần hỏi; test truyền hàm không chờ. */
  wait?: (ms: number) => Promise<void>;
}

const deployDir = (dir: string) => join(dir, '.aipso', 'deploy');
const composeFile = (dir: string) => join(deployDir(dir), 'docker-compose.yml');
const slugOf = (dir: string) =>
  basename(dir).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'web';
/** Hai dự án trùng tên thư mục vẫn là hai bản deploy riêng, không đè dữ liệu của nhau. */
const hashOf = (dir: string) => createHash('sha256').update(dir).digest('hex').slice(0, 6);
const posix = (p: string) => p.replace(/\\/g, '/') || '.';
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export const DOCKERFILE = `# Do AIPSO sinh khi bấm Deploy. Ghi đè mỗi lần deploy.
FROM node:22-alpine AS build
RUN apk add --no-cache openssl
WORKDIR /app
COPY . .
RUN if [ -f .env.example ]; then cp .env.example .env; fi
# Giao diện gọi API cùng địa chỉ với trang: mở bằng localhost, địa chỉ trong mạng hay link công khai đều chạy.
ENV VITE_API_URL=/api DATABASE_URL=postgresql://app:app@db:5432/app?schema=public
RUN npm ci && npm run build

FROM build AS backend
WORKDIR /app/backend
# Tạo bảng rồi mới chạy; dữ liệu mẫu chỉ nạp lần đầu để lần deploy sau không xóa dữ liệu đã nhập.
CMD ["sh", "-c", "set -e; if [ -d prisma/migrations ]; then npx prisma migrate deploy; else npx prisma db push; fi; mkdir -p uploads; if [ ! -f uploads/.aipso-seeded ]; then npm run db:reseed; touch uploads/.aipso-seeded; fi; exec npm start"]

FROM nginx:1.28-alpine AS web
COPY --from=build /app/frontend/dist /usr/share/nginx/html
`;

export const DOCKERIGNORE = ['**/node_modules', '**/dist', '**/.cache', '**/uploads', '**/tmp-uploads', 'backend/src/generated', '.env', '.git', '.aipso', '.metrics', 'acceptance-report', 'test-results'].join('\n') + '\n';

/** Docker giữ log không giới hạn: chạy lâu là đầy ổ. Mỗi dịch vụ giữ tối đa 3 file 10 MB. */
export const LOG_LIMIT = `x-logging: &log
  driver: json-file
  options: { max-size: "10m", max-file: "3" }
`;

export const NGINX = `# Do AIPSO sinh khi bấm Deploy.
server {
  listen 80;
  root /usr/share/nginx/html;
  client_max_body_size 200m;
  gzip on;
  gzip_types text/css application/javascript application/json image/svg+xml;
  add_header X-Content-Type-Options nosniff always;
  add_header X-Frame-Options SAMEORIGIN always;
  add_header Referrer-Policy strict-origin-when-cross-origin always;

  location ~ ^/(api|uploads)(/|$) {
    proxy_pass http://backend:4000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_buffering off;
  }
  # File giao diện có mã băm trong tên: đổi nội dung là đổi tên, nên trình duyệt được nhớ lâu.
  location /assets/ {
    add_header Cache-Control "public, max-age=31536000, immutable";
    add_header X-Content-Type-Options nosniff always;
    try_files $uri =404;
  }
  location ~ ^/(robots\\.txt|sitemap\\.xml)$ {
    rewrite ^/(.*)$ /api/seo/$1 break;
    proxy_pass http://backend:4000;
    proxy_set_header Host $http_host;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
  location / {
    try_files $uri @page;
  }
  # Trang web: xin HTML đã gắn tiêu đề, ảnh (SEO). Web cũ chưa có, hoặc backend bận, thì trả index.html như thường.
  location @page {
    rewrite ^ /api/seo/page break;
    proxy_pass http://backend:4000;
    proxy_set_header Host $http_host;
    proxy_set_header X-Page-Path $request_uri;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_intercept_errors on;
    error_page 404 429 500 502 503 504 = /index.html;
  }
}
`;

/**
 * Thư mục đóng gói. Docker Compose lỗi khi tên thư mục có dấu tiếng Việt ("x-docker-expose-session-sharedkey contains
 * value with non-printable ASCII characters"), nên trỏ qua một lối tắt tên không dấu. Chỉ gỡ lối tắt bằng unlink,
 * không xóa đệ quy (sẽ xóa luôn mã web).
 */
function buildContext(o: DeployOptions): string {
  if (!/[^\x20-\x7e]/.test(basename(o.khung))) return posix(relative(deployDir(o.dir), o.khung));
  const root = join(tmpdir(), 'aipso-deploy');
  mkdirSync(root, { recursive: true });
  const link = join(root, `${slugOf(o.khung)}-${hashOf(o.khung)}`);
  if (lstatSync(link, { throwIfNoEntry: false })) unlinkSync(link);
  symlinkSync(o.khung, link, 'junction');
  return posix(link);
}

function compose(o: DeployOptions, port: number): string {
  const here = deployDir(o.dir);
  const context = buildContext(o);
  // Đường dẫn đầy đủ: tính từ lối tắt thì đường dẫn tương đối sẽ trỏ sai chỗ.
  const dockerfile = posix(join(here, 'Dockerfile'));
  const env = posix(relative(here, join(o.khung, existsSync(join(o.khung, '.env')) ? '.env' : '.env.example')));
  const q = (s: string) => JSON.stringify(s);
  const build = (target: string) => `    build:
      context: ${q(context)}
      dockerfile: ${q(dockerfile)}
      target: ${target}`;
  return `# Do AIPSO sinh khi bấm Deploy. Dừng: docker compose -f .aipso/deploy/docker-compose.yml down
name: ${q(`aipso-${slugOf(o.dir)}-${hashOf(o.dir)}`)}
${LOG_LIMIT}services:
  db:
    logging: *log
    image: postgres:16.4
    environment: { POSTGRES_USER: app, POSTGRES_PASSWORD: app, POSTGRES_DB: app }
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U app"]
      interval: 3s
      timeout: 3s
      retries: 40
    volumes: [dbdata:/var/lib/postgresql/data]
  backend:
    logging: *log
${build('backend')}
    env_file: ${q(env)}
    environment:
      DATABASE_URL: "postgresql://app:app@db:5432/app?schema=public"
      PORT: "4000"
      CORS_ORIGIN: "http://localhost:${port}"
    depends_on:
      db: { condition: service_healthy }
    volumes: [uploads:/app/backend/uploads]
    restart: on-failure:3
  web:
    logging: *log
${build('web')}
    ports: ["${port}:80"]
    volumes: ["./nginx.conf:/etc/nginx/conf.d/default.conf:ro"]
    depends_on: [backend]
  tunnel:
    image: ${TUNNEL_IMAGE}
    profiles: [public]
    command: ["tunnel", "--no-autoupdate", "--url", "http://web:80"]
    depends_on: [web]
volumes:
  dbdata: {}
  uploads: {}
`;
}

const docker = (o: Pick<DeployOptions, 'dir' | 'khung' | 'shell' | 'signal'>, args: string[], timeoutMs = 60_000) =>
  o.shell.run('docker', args, { cwd: o.khung, timeoutMs, logFile: join(o.dir, '.aipso', 'tmp', 'deploy.log'), ...(o.signal ? { signal: o.signal } : {}) });
const composeArgs = (dir: string) => ['compose', '-f', composeFile(dir)];

/** Cổng đang dùng của bản deploy (để deploy lại giữ nguyên địa chỉ); chưa chạy thì null. */
async function runningPort(o: Pick<DeployOptions, 'dir' | 'khung' | 'shell' | 'signal'>): Promise<number | null> {
  if (!existsSync(composeFile(o.dir))) return null;
  const r = await docker(o, [...composeArgs(o.dir), 'port', 'web', '80']);
  const m = r.code === 0 ? /:(\d+)\s*$/.exec(r.tail.trim()) : null;
  return m ? Number(m[1]) : null;
}

export async function deployWeb(o: DeployOptions): Promise<{ url: string; port: number }> {
  if (!existsSync(join(o.khung, 'package.json'))) throw new Error('Chưa thấy mã web trong dự án: dựng khung và build trước khi Deploy.');
  if ((await docker(o, ['info', '--format', '{{.ServerVersion}}'])).code !== 0) throw new Error('Chưa chạy được Docker. Mở Docker Desktop, chờ nó sẵn sàng rồi bấm Deploy lại.');
  let port = await runningPort(o);
  if (!port) {
    // claimed: dự án khác đang đóng gói đã chọn cổng nhưng chưa bật.
    // Kiểm claimed sau khi chờ portFree: lần deploy khác có thể vừa nhận cổng này trong lúc chờ.
    for (port = FIRST_PORT; port < FIRST_PORT + 20 && (!(await o.shell.portFree(port)) || claimed.has(port)); ) port++;
  }
  claimed.add(port);
  try {
    return await up(o, port);
  } finally {
    claimed.delete(port);
  }
}

const claimed = new Set<number>();

async function up(o: DeployOptions, port: number): Promise<{ url: string; port: number }> {
  mkdirSync(deployDir(o.dir), { recursive: true });
  const write = (name: string, text: string) => writeFileSync(join(deployDir(o.dir), name), text, 'utf8');
  write('Dockerfile', DOCKERFILE);
  write('Dockerfile.dockerignore', DOCKERIGNORE);
  write('nginx.conf', NGINX);
  write('docker-compose.yml', compose(o, port));

  o.progress?.('đóng gói và bật web (lần đầu mất vài phút để tải và cài)');
  const built = await docker(o, [...composeArgs(o.dir), 'up', '-d', '--build'], BUILD_TIMEOUT);
  if (built.code !== 0) throw new Error(`Đóng gói lỗi. ${built.tail.split('\n').filter(Boolean).slice(-6).join(' ').slice(0, 600)}`);

  o.progress?.('chờ web trả lời');
  const wait = o.wait ?? sleep;
  for (let i = 0; i < 90; i++) {
    if ((await o.shell.httpGet(`http://localhost:${port}/api/health`, 3000))?.status === 200) return { url: `http://localhost:${port}`, port };
    if (o.signal?.aborted) throw new Error('Đã hủy.');
    await wait(2000);
  }
  const logs = await docker(o, [...composeArgs(o.dir), 'logs', '--no-log-prefix', '--tail', '8', 'backend']);
  throw new Error(`Web đã bật nhưng API chưa trả lời sau 3 phút. ${logs.tail.split('\n').filter(Boolean).slice(-6).join(' ').slice(0, 600)}`);
}

/** Bật đường hầm tạm của Cloudflare tới bản deploy đang chạy; link mất khi dừng hoặc tắt máy. */
export async function publicLink(o: DeployOptions): Promise<string> {
  o.progress?.('mở link công khai');
  const args = [...composeArgs(o.dir), '--profile', 'public'];
  const up = await docker(o, [...args, 'up', '-d', '--force-recreate', 'tunnel'], 10 * 60_000);
  if (up.code !== 0) throw new Error(`Chưa mở được link công khai. ${up.tail.slice(-300)}`);
  const wait = o.wait ?? sleep;
  // Bộ chạy lệnh chỉ trả 40 dòng cuối, còn cloudflared in link ở đầu rồi in thêm bảng kiểm tra dài: đọc cả file.
  const logFile = join(o.dir, '.aipso', 'tmp', 'tunnel.log');
  for (let i = 0; i < 40; i++) {
    const logs = await o.shell.run('docker', [...args, 'logs', '--no-log-prefix', 'tunnel'], { cwd: o.khung, timeoutMs: 60_000, logFile, ...(o.signal ? { signal: o.signal } : {}) });
    const full = existsSync(logFile) ? readFileSync(logFile, 'utf8') : '';
    const url = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/.exec(`${full}\n${logs.tail}`)?.[0];
    if (url) return url;
    if (o.signal?.aborted) throw new Error('Đã hủy.');
    await wait(1500);
  }
  throw new Error('Chưa lấy được link công khai: kiểm tra mạng rồi bấm lại.');
}

/** Tắt bản deploy và đường hầm; giữ dữ liệu (volume) cho lần deploy sau. Chưa deploy thì thôi. */
export async function stopDeploy(o: Pick<DeployOptions, 'dir' | 'khung' | 'shell' | 'signal'>): Promise<boolean> {
  if (!existsSync(composeFile(o.dir))) return false;
  const r = await docker(o, [...composeArgs(o.dir), '--profile', 'public', 'down'], 5 * 60_000);
  if (r.code !== 0) throw new Error(`Chưa dừng được bản deploy. ${r.tail.slice(-300)}`);
  return true;
}
