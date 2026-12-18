import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { confirmRescaffold, requestBuild, waitHealthy } from './build-actions.js';

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'NGUYỄN CÔNG TÀI m4 '));
  await mkdir(join(dir, '.aipso', 'input'), { recursive: true });
});
afterEach(() => rm(dir, { recursive: true, force: true }));
const read = async () => JSON.parse(await readFile(join(dir, '.aipso', 'input', 'build.json'), 'utf8'));

describe('M4: yêu cầu build', () => {
  it('ghi build.json theo chế độ đã chọn, số worker của M1; giữ xác nhận dựng lại khung đang có', async () => {
    await writeFile(join(dir, '.aipso', 'input', 'run-options.json'), JSON.stringify({ runMode: 'auto', budgetTokens: null, budgetMinutes: null, workers: 4, buildAfterScaffold: false }));
    await requestBuild(dir, 'parallel', new Date('2026-12-06T00:00:00.000Z'));
    // So web với mockup (S2-81): run-options không có trường thì bật.
    expect(await read()).toEqual({ mode: 'parallel', workers: 4, requestedAt: '2026-12-06T00:00:00.000Z', rescaffoldOk: false, compareUi: true });
    await confirmRescaffold(dir, new Date('2026-12-06T01:00:00.000Z'));
    expect((await read()).rescaffoldOk).toBe(true);
    await requestBuild(dir, 'sequential', new Date('2026-12-06T02:00:00.000Z'));
    expect(await read()).toMatchObject({ mode: 'sequential', rescaffoldOk: true });
  });

  it('tắt "So web với mockup" ở M1/M4 thì yêu cầu build không so (S2-81)', async () => {
    await writeFile(join(dir, '.aipso', 'input', 'run-options.json'), JSON.stringify({ runMode: 'auto', budgetTokens: null, budgetMinutes: null, workers: 2, buildAfterScaffold: false, compareUi: false }));
    await requestBuild(dir, 'sequential', new Date('2026-12-06T00:00:00.000Z'));
    expect((await read()).compareUi).toBe(false);
  });

  it('dựng lại khung khi chưa có build.json: tạo yêu cầu lần lượt kèm xác nhận', async () => {
    await confirmRescaffold(dir, new Date('2026-12-06T01:00:00.000Z'));
    expect(await read()).toMatchObject({ mode: 'sequential', rescaffoldOk: true, workers: 3 });
  });

  it('chờ health: đạt khi trả 200, hết giờ thì false', async () => {
    let n = 0;
    expect(await waitHealthy(async () => (++n < 3 ? null : 200), 1000, 1)).toBe(true);
    expect(await waitHealthy(async () => 503, 20, 1)).toBe(false);
  });
});

describe('M4: Mở website mở trang đầu tiên của web', () => {
  it('có "/" thì mở "/"; không có thì trang công khai đầu tiên không tham số; không có gì thì "/"', async () => {
    const { homeRoute } = await import('./build-actions.js');
    expect(homeRoute([{ route: '/menu', auth: 'public' }, { route: '/', auth: 'public' }])).toBe('/');
    expect(homeRoute([{ route: '/login', auth: 'guest' }, { route: '/menu/:id', auth: 'public' }, { route: '/menu', auth: 'public' }, { route: '*', auth: 'public' }])).toBe('/menu');
    expect(homeRoute([{ route: '/quan-tri', auth: 'STAFF' }])).toBe('/quan-tri');
    expect(homeRoute([])).toBe('/');
  });
});
