import { mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { deployWeb, publicLink, stopDeploy } from './deploy';
import type { Shell } from './shell';

function project(khungDir = '.') {
  const dir = mkdtempSync(join(process.env.AIPSO_TEST_TMP || tmpdir(), 'Dự án deploy '));
  const khung = join(dir, khungDir);
  mkdirSync(join(khung, 'backend', 'prisma'), { recursive: true });
  writeFileSync(join(khung, 'package.json'), '{}');
  writeFileSync(join(khung, '.env.example'), 'JWT_SECRET=x\n');
  return { dir, khung, aipsoDir: join(dir, '.aipso') };
}

function fake(o: { fail?: string; running?: number; busy?: number[]; logs?: string; health?: number } = {}) {
  const calls: string[] = [];
  const shell = {
    run: async (cmd: string, args: string[]) => {
      const line = `${cmd} ${args.join(' ')}`;
      calls.push(line);
      if (o.fail && line.includes(o.fail)) return { code: 1, tail: 'lỗi giả: no space left', ms: 1 };
      if (line.includes(' port web ')) return { code: o.running ? 0 : 1, tail: o.running ? `0.0.0.0:${o.running}` : '', ms: 1 };
      if (line.includes(' logs ')) return { code: 0, tail: o.logs ?? '', ms: 1 };
      return { code: 0, tail: '', ms: 1 };
    },
    portFree: async (p: number) => !(o.busy ?? []).includes(p),
    httpGet: async () => ({ status: o.health ?? 200, body: '{}' }),
    start: () => {
      throw new Error('không dùng');
    },
  } as unknown as Shell;
  return { shell, calls };
}

const read = (aipsoDir: string, f: string) => readFileSync(join(aipsoDir, 'deploy', f), 'utf8');
const wait = async () => {};

describe('Deploy bản chạy thật trên máy (S2-145)', () => {
  it('ghi tệp vào .aipso/deploy, không đụng mã web; bật compose và trả địa chỉ', async () => {
    const p = project('web');
    const s = fake();
    const r = await deployWeb({ ...p, shell: s.shell, wait });
    expect(r.url).toBe('http://localhost:8080');
    const compose = read(p.aipsoDir, 'docker-compose.yml');
    expect(compose).toContain('context: "../../web"');
    expect(compose).toMatch(/dockerfile: ".*\/\.aipso\/deploy\/Dockerfile"/);
    expect(compose).toContain('env_file: "../../web/.env.example"');
    expect(compose).toContain('"8080:80"');
    // Database của bản deploy không mở cổng ra máy: không đụng database lúc build (5432).
    expect(compose).not.toContain('5432:5432');
    expect(read(p.aipsoDir, 'Dockerfile')).toContain('npm ci');
    expect(read(p.aipsoDir, 'Dockerfile.dockerignore').split('\n')).toEqual(expect.arrayContaining(['**/node_modules', '.env', '.aipso']));
    expect(read(p.aipsoDir, 'nginx.conf')).toContain('proxy_pass http://backend:4000');
    expect(s.calls.some((c) => c.includes('up -d --build'))).toBe(true);
    expect(() => readFileSync(join(p.khung, 'Dockerfile'))).toThrow();
  });

  it('có .env thì dùng .env; cổng 8080 bận thì lấy cổng kế; đang chạy sẵn thì giữ cổng cũ', async () => {
    const p = project();
    writeFileSync(join(p.khung, '.env'), 'JWT_SECRET=y\n');
    expect((await deployWeb({ ...p, shell: fake({ busy: [8080] }).shell, wait })).url).toBe('http://localhost:8081');
    expect(read(p.aipsoDir, 'docker-compose.yml')).toMatch(/env_file: "..\/..\/.env"/);
    expect((await deployWeb({ ...p, shell: fake({ running: 8085, busy: [8085] }).shell, wait })).url).toBe('http://localhost:8085');
  });

  it('Docker chưa chạy hoặc đóng gói lỗi thì báo rõ', async () => {
    await expect(deployWeb({ ...project(), shell: fake({ fail: 'docker info' }).shell, wait })).rejects.toThrow(/Docker Desktop/);
    await expect(deployWeb({ ...project(), shell: fake({ fail: 'up -d --build' }).shell, wait })).rejects.toThrow(/no space left/);
    await expect(deployWeb({ ...project(), shell: fake({ health: 502 }).shell, wait })).rejects.toThrow(/chưa trả lời/);
  });

  it('link công khai lấy từ nhật ký đường hầm; dừng thì tắt cả đường hầm, giữ dữ liệu', async () => {
    const p = project();
    const s = fake({ logs: 'INF |  https://abc-def-12.trycloudflare.com  |' });
    await deployWeb({ ...p, shell: s.shell, wait });
    expect(await publicLink({ ...p, shell: s.shell, wait })).toBe('https://abc-def-12.trycloudflare.com');
    expect(s.calls.some((c) => c.includes('--profile public up -d --force-recreate tunnel'))).toBe(true);
    await stopDeploy({ ...p, shell: s.shell });
    const down = s.calls.find((c) => c.endsWith(' down'))!;
    expect(down).toContain('--profile public');
    expect(down).not.toContain('-v');
  });

  it('link nằm đầu nhật ký dài (cloudflared in thêm bảng kiểm tra sau đó) vẫn lấy được', async () => {
    const p = project();
    const full = ['INF |  https://early-link-1.trycloudflare.com  |', ...Array.from({ length: 80 }, (_, i) => `INF precheck ${i}`)].join('\n');
    const s = fake();
    // Như bộ chạy thật: ghi đủ ra file nhật ký, chỉ trả về 40 dòng cuối.
    const shell: Shell = {
      ...s.shell,
      run: async (cmd, args, o) => {
        if (!args.includes('logs')) return s.shell.run(cmd, args, o);
        mkdirSync(dirname(o.logFile!), { recursive: true });
        writeFileSync(o.logFile!, full);
        return { code: 0, tail: full.split('\n').slice(-40).join('\n'), ms: 1, timedOut: false };
      },
    };
    await deployWeb({ ...p, shell, wait });
    expect(await publicLink({ ...p, shell, wait })).toBe('https://early-link-1.trycloudflare.com');
  });

  it('không có link sau thời gian chờ thì báo lỗi', async () => {
    const p = project();
    const s = fake({ logs: 'ERR failed to request quick Tunnel' });
    await deployWeb({ ...p, shell: s.shell, wait });
    await expect(publicLink({ ...p, shell: s.shell, wait })).rejects.toThrow(/link công khai/);
  });
});

describe('Deploy: thư mục dự án có dấu tiếng Việt (S2-145)', () => {
  it('docker compose lỗi với tên thư mục có dấu: đóng gói qua lối tắt tên không dấu trỏ vào đó', async () => {
    const p = project('Web đặt lịch');
    await deployWeb({ ...p, shell: fake().shell, wait });
    await deployWeb({ ...p, shell: fake().shell, wait });
    const context = JSON.parse(/context: (".*")/.exec(read(p.aipsoDir, 'docker-compose.yml'))![1]!) as string;
    expect(context.split('/').pop()).toMatch(/^[a-z0-9-]+$/);
    expect(realpathSync(context)).toBe(realpathSync(p.khung));
  });
});

describe('Deploy nhiều dự án (S2-145)', () => {
  it('trùng tên thư mục vẫn là hai bản riêng; deploy cùng lúc không chọn trùng cổng', async () => {
    const a = project('web');
    const b = project('web');
    const [x, y] = await Promise.all([deployWeb({ ...a, dir: a.khung, shell: fake().shell, wait }), deployWeb({ ...b, dir: b.khung, shell: fake().shell, wait })]);
    expect([x.port, y.port].sort()).toEqual([8080, 8081]);
    const name = (d: string) => /^name: (.+)$/m.exec(readFileSync(join(d, '.aipso', 'deploy', 'docker-compose.yml'), 'utf8'))![1];
    expect(name(a.khung)).not.toBe(name(b.khung));
  });
});
