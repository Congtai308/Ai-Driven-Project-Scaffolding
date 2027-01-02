/**
 * Cổng cho "Mở website" (S2-145): mặc định 3000, 4000, 5432 như trước. Web của dự án khác đang giữ cổng thì lấy cổng kế,
 * truyền qua biến môi trường của terminal, không sửa mã web.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Shell } from '@aipco/core/team';

export interface WebPlan {
  fe: number;
  be: number;
  db: number;
  env: Record<string, string>;
  /** Lệnh chạy web: dạng tham số cho tiến trình nền và dạng dòng lệnh cho terminal. */
  dev: [string, string[]];
  commands: string[];
}

const DEFAULT_URL = 'postgresql://app:app@localhost:5432/app?schema=public';

function databaseUrl(khung: string): string {
  const file = ['.env', '.env.example'].map((f) => join(khung, f)).find((f) => existsSync(f));
  return (file && /^DATABASE_URL=(.+)$/m.exec(readFileSync(file, 'utf8'))?.[1]?.trim().replace(/^"|"$/g, '')) || DEFAULT_URL;
}

type Post = (url: string, init?: RequestInit) => Promise<Response>;

/**
 * Web đang chạy nhưng đăng nhập tài khoản mẫu trả lỗi máy chủ: database của nó không còn đúng
 * (cổng bị dự án khác lấy mất) dù /health vẫn "ok".
 */
export function signInBroken(khung: string, post: Post = fetch): (be: number) => Promise<boolean> {
  return async (be) => {
    try {
      const a = (JSON.parse(readFileSync(join(khung, 'blueprint.json'), 'utf8')) as { seed?: { accounts?: { email: string; password: string }[] } }).seed?.accounts?.[0];
      if (!a) return false;
      const r = await post(`http://localhost:${be}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: a.email, password: a.password }), signal: AbortSignal.timeout(5000) });
      return r.status >= 500;
    } catch {
      return false;
    }
  };
}

/** Web của đúng dự án này đang chạy sẵn (kể cả sau khi mở lại VS Code): so tên ở thẻ title, bỏ web đã hỏng. */
export async function findRunning(name: string, shell: Shell, broken?: (be: number) => Promise<boolean>): Promise<{ fe: number; be: number } | null> {
  if (!name) return null;
  for (let n = 0; n < 20; n++) {
    const fe = 3000 + n;
    const be = 4000 + n;
    if (await shell.portFree(fe)) continue;
    const title = /<title>([^<]*)<\/title>/.exec((await shell.httpGet(`http://localhost:${fe}/`, 3000))?.body ?? '')?.[1];
    if (title?.trim() === name && (await shell.httpGet(`http://localhost:${be}/api/health`, 3000))?.status === 200 && !(await broken?.(be))) return { fe, be };
  }
  return null;
}

export async function planWeb(o: { dir: string; khung: string; shell: Shell; held?: Set<number> }): Promise<WebPlan> {
  // Kiểm held sau khi chờ: lần bấm khác có thể vừa giữ cổng này.
  const free = async (p: number) => (await o.shell.portFree(p)) && !o.held?.has(p);
  let n = 0;
  while (n < 20 && !((await free(3000 + n)) && (await free(4000 + n)))) n++;
  const fe = 3000 + n;
  const be = 4000 + n;
  // Database của chính dự án đang chạy sẵn thì giữ nguyên cổng của nó.
  const own = await o.shell.run('docker', ['compose', 'port', 'db', '5432'], { cwd: o.khung, timeoutMs: 20_000 });
  let db = own.code === 0 ? Number(/:(\d+)\s*$/.exec(own.tail.trim())?.[1] ?? 0) : 0;
  if (!db) for (db = 5432; db < 5452 && !(await free(db)); ) db++;
  // Trong lúc chờ Docker trả lời, lần bấm khác đã giữ mất cổng web: chọn lại.
  if (o.held?.has(fe) || o.held?.has(be) || (!own.tail && o.held?.has(db))) return planWeb(o);
  for (const p of [fe, be, db]) o.held?.add(p);

  const env: Record<string, string> = {};
  if (db !== 5432) {
    const override = join(o.dir, '.aipso', 'dev', 'compose.override.yml');
    mkdirSync(join(o.dir, '.aipso', 'dev'), { recursive: true });
    writeFileSync(override, `# Do AIPSO sinh: cổng 5432 đang bị dự án khác giữ.\nservices:\n  db:\n    ports: !override ["${db}:5432"]\n`, 'utf8');
    env.COMPOSE_PATH_SEPARATOR = ';';
    env.COMPOSE_FILE = `${join(o.khung, 'docker-compose.yml')};${override}`;
    env.DATABASE_URL = databaseUrl(o.khung).replace(/@([^/:]+):\d+\//, `@$1:${db}/`);
  }
  let dev: [string, string[]] = ['npm', ['run', 'dev:all']];
  if (n) {
    env.PORT = String(be);
    env.CORS_ORIGIN = `http://localhost:${fe}`;
    env.VITE_API_URL = `http://localhost:${be}/api`;
    dev = ['npx', ['concurrently', '-k', '-n', 'fe,be', `npm exec -w frontend -- vite --port ${fe} --strictPort`, 'npm run dev:be']];
  }
  const line = [dev[0], ...dev[1].map((a) => (a.includes(' ') ? `"${a}"` : a))].join(' ');
  return { fe, be, db, env, dev, commands: ['npm run db:up', line] };
}
