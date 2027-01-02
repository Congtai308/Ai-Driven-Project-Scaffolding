import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Shell } from '@aipco/core/team';
import { describe, expect, it } from 'vitest';
import { findRunning, planWeb, signInBroken } from './web-ports.js';

function setup(busy: number[], ownDb?: number) {
  const dir = mkdtempSync(join(tmpdir(), 'Dự án web '));
  mkdirSync(join(dir, '.aipso'), { recursive: true });
  writeFileSync(join(dir, '.env.example'), 'DATABASE_URL=postgresql://app:app@localhost:5432/app?schema=public\n');
  const shell = {
    portFree: async (p: number) => !busy.includes(p),
    run: async () => ({ code: ownDb ? 0 : 1, tail: ownDb ? `0.0.0.0:${ownDb}` : '', ms: 1 }),
  } as unknown as Shell;
  return { dir, shell };
}

describe('Mở website khi đã có web khác đang chạy (S2-145)', () => {
  it('cổng mặc định trống: chạy đúng như trước, không đặt biến gì', async () => {
    const s = setup([]);
    const p = await planWeb({ dir: s.dir, khung: s.dir, shell: s.shell });
    expect(p).toMatchObject({ fe: 3000, be: 4000, db: 5432, env: {}, commands: ['npm run db:up', 'npm run dev:all'] });
  });

  it('web khác đang giữ 3000, 4000, 5432: lấy cổng kế, báo cho giao diện, API và database cùng biết', async () => {
    const s = setup([3000, 4000, 5432]);
    const p = await planWeb({ dir: s.dir, khung: s.dir, shell: s.shell });
    expect(p).toMatchObject({ fe: 3001, be: 4001, db: 5433 });
    expect(p.env).toMatchObject({
      PORT: '4001',
      CORS_ORIGIN: 'http://localhost:3001',
      VITE_API_URL: 'http://localhost:4001/api',
      DATABASE_URL: 'postgresql://app:app@localhost:5433/app?schema=public',
      COMPOSE_PATH_SEPARATOR: ';',
    });
    const override = p.env.COMPOSE_FILE!.split(';')[1]!;
    expect(readFileSync(override, 'utf8')).toContain('ports: !override ["5433:5432"]');
    expect(p.commands[1]).toContain('vite --port 3001 --strictPort');
  });

  it('database của chính dự án đang chạy thì giữ cổng đó', async () => {
    const s = setup([5432], 5432);
    expect(await planWeb({ dir: s.dir, khung: s.dir, shell: s.shell })).toMatchObject({ fe: 3000, be: 4000, db: 5432, env: {} });
  });

  it('chỉ database bị dự án khác chiếm: đổi cổng database, web vẫn ở 3000', async () => {
    const s = setup([5432]);
    const p = await planWeb({ dir: s.dir, khung: s.dir, shell: s.shell });
    expect(p).toMatchObject({ fe: 3000, be: 4000, db: 5433, commands: ['npm run db:up', 'npm run dev:all'] });
    expect(p.env.PORT).toBeUndefined();
  });

  it('hai lần bấm cùng lúc không trùng cổng', async () => {
    const a = setup([]);
    const b = setup([]);
    const held = new Set<number>();
    const [x, y] = await Promise.all([planWeb({ dir: a.dir, khung: a.dir, shell: a.shell, held }), planWeb({ dir: b.dir, khung: b.dir, shell: b.shell, held })]);
    expect([x!.fe, y!.fe].sort()).toEqual([3000, 3001]);
    expect(x!.db).not.toBe(y!.db);
  });

  it('bấm hai dự án liền nhau (web đầu chưa kịp lên) thì không chọn trùng cổng', async () => {
    const a = setup([]);
    const b = setup([]);
    const held = new Set<number>();
    await planWeb({ dir: a.dir, khung: a.dir, shell: a.shell, held });
    expect(await planWeb({ dir: b.dir, khung: b.dir, shell: b.shell, held })).toMatchObject({ fe: 3001, be: 4001, db: 5433 });
  });
});

describe('tìm web đang chạy của đúng dự án', () => {
  const web = (titles: Record<number, string>) =>
    ({
      portFree: async (p: number) => !(p in titles) && !((p - 1000) in titles),
      httpGet: async (url: string) => {
        const port = Number(/:(\d+)/.exec(url)![1]);
        return url.endsWith('/api/health') ? { status: 200, body: '' } : { status: 200, body: `<title>${titles[port] ?? ''}</title>` };
      },
    }) as unknown as Shell;

  it('lấy đúng cổng của dự án theo tên, không mở nhầm web khác ở 3000', async () => {
    const shell = web({ 3000: 'Phòng khám', 3001: 'Chợ mã nguồn' });
    expect(await findRunning('Chợ mã nguồn', shell)).toEqual({ fe: 3001, be: 4001 });
    expect(await findRunning('Quán cà phê', shell)).toBeNull();
    expect(await findRunning('', shell)).toBeNull();
  });

  it('web của dự án đang chạy mà đăng nhập lỗi máy chủ (nối nhầm database) thì không dùng lại', async () => {
    const shell = web({ 3000: 'Chợ mã nguồn', 3001: 'Chợ mã nguồn' });
    expect(await findRunning('Chợ mã nguồn', shell, async (be) => be === 4000)).toEqual({ fe: 3001, be: 4001 });
    expect(await findRunning('Chợ mã nguồn', shell, async () => true)).toBeNull();
  });

  it('chỉ coi là hỏng khi đăng nhập tài khoản mẫu trả lỗi 5xx', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'web '));
    writeFileSync(join(dir, 'blueprint.json'), JSON.stringify({ seed: { accounts: [{ email: 'a@b.c', password: 'x' }] } }));
    const sent: string[] = [];
    const broken = (status: number) => signInBroken(dir, async (url, init) => (sent.push(`${url} ${String(init?.body)}`), { status } as Response))(4000);
    expect(await broken(500)).toBe(true);
    expect(await broken(201)).toBe(false);
    expect(await broken(401)).toBe(false);
    expect(sent[0]).toBe('http://localhost:4000/api/auth/login {"email":"a@b.c","password":"x"}');
    expect(await signInBroken(join(dir, 'khong-co'))(4000)).toBe(false);
  });
});
