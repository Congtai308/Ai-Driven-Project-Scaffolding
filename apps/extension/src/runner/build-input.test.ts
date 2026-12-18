import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AipsoStore } from '../store/aipso-store.js';
import { buildStarted, clearRescaffoldOk, loadBuildRequest } from './build-input.js';

let dir: string;
let store: AipsoStore;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'NGUYỄN CÔNG TÀI build '));
  store = new AipsoStore(dir);
  await mkdir(join(dir, '.aipso', 'input'), { recursive: true });
});
afterEach(() => rm(dir, { recursive: true, force: true }));

const now = () => new Date('2026-12-06T01:02:03.000Z');
const runOptions = (buildAfterScaffold: boolean) =>
  writeFile(join(dir, '.aipso', 'input', 'run-options.json'), JSON.stringify({ runMode: 'auto', budgetTokens: null, budgetMinutes: null, workers: 4, buildAfterScaffold }));

describe('yêu cầu build của runner', () => {
  it('không có build.json, không bật "build luôn" → không build', async () => {
    await runOptions(false);
    expect(await loadBuildRequest(store, now)).toBeNull();
  });

  it('bật "Xong khung thì build luôn" ở M1 → yêu cầu lần lượt, số worker của M1, ghi build.json', async () => {
    await runOptions(true);
    const r = await loadBuildRequest(store, now);
    expect(r).toEqual({ mode: 'sequential', workers: 4, requestedAt: '2026-12-06T01:02:03.000Z', rescaffoldOk: false, compareUi: true });
    expect(await loadBuildRequest(store, () => new Date(0))).toEqual(r);
  });

  it('"build luôn" với khung có từ 4 module → song song (khung báo số module trong design/scaffold.json)', async () => {
    await runOptions(true);
    await mkdir(join(dir, '.aipso', 'design'), { recursive: true });
    const meta = { kind: 'scaffold', owner: 'scaffold', schemaVersion: 1, inputs: {}, hash: 'a'.repeat(64), runId: 'r1', producedAt: '2026-12-06T00:00:00.000Z' };
    const data = { slug: 'tin-tuc', files: 10, counts: { requirements: 60, entities: 8, endpoints: 40, pages: 20, modules: 7 }, validator: { errors: 0, warnings: 0, issues: [] }, outDir: 'tin-tuc' };
    await writeFile(join(dir, '.aipso', 'design', 'scaffold.json'), JSON.stringify({ meta, data }));
    expect((await loadBuildRequest(store, now))?.mode).toBe('parallel');
  });

  it('có build.json (bấm M4) → dùng đúng chế độ đã chọn', async () => {
    await writeFile(join(dir, '.aipso', 'input', 'build.json'), JSON.stringify({ mode: 'parallel', workers: 2, requestedAt: '2026-12-06T00:00:00.000Z' }));
    expect((await loadBuildRequest(store, now))?.mode).toBe('parallel');
  });

  it('đã bắt đầu build khi có kết quả nền tảng hoặc phần đang dở', async () => {
    expect(await buildStarted(store)).toBe(false);
    await mkdir(join(dir, '.aipso', 'modules', 'orders'), { recursive: true });
    await writeFile(join(dir, '.aipso', 'modules', 'orders', 'progress.json'), '{}');
    expect(await buildStarted(store)).toBe(true);
  });

  it('dựng lại khung xong thì bỏ xác nhận (lần sau lại hỏi)', async () => {
    await writeFile(join(dir, '.aipso', 'input', 'build.json'), JSON.stringify({ mode: 'parallel', workers: 2, requestedAt: '2026-12-06T00:00:00.000Z', rescaffoldOk: true }));
    await clearRescaffoldOk(store);
    expect((await loadBuildRequest(store, now))?.rescaffoldOk).toBe(false);
  });
});
