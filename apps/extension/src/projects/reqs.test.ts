import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ARTIFACT_PATHS, STORE_SCHEMA_VERSION } from '@aipco/contracts';
import { assembleBlueprint, ecommerceFixture } from '@aipco/blueprint';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AipsoStore } from '../store/aipso-store.js';
import { reqsView } from './reqs.js';

let dir: string;
let store: AipsoStore;
const meta = (kind: string) => ({ kind, owner: 'spec', schemaVersion: 1, inputs: {}, hash: 'a'.repeat(64), runId: 'r1', producedAt: '2026-12-18T00:00:00.000Z' });
const put = (path: string, data: unknown) => store.writeJson(path, { meta: meta(path), data });

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'NGUYỄN CÔNG TÀI reqs '));
  store = new AipsoStore(dir);
  await store.init({ schemaVersion: STORE_SCHEMA_VERSION, id: '00000000-0000-4000-8000-000000000001', name: 'Shop', description: 'Web bán hàng', aipsoVersion: '0.0.0', createdAt: '2026-12-18T00:00:00.000Z', steps: { analyze: 'done', design: 'done', scaffold: 'done', build: 'pending' } });
});
afterEach(() => rm(dir, { recursive: true, force: true }));

describe('reqsView: dữ liệu Tiến độ chức năng (S2-86)', () => {
  it('chưa có Spec: rỗng; có Spec + Kiến trúc + test: module, số test; chưa dựng khung thì chưa có phần build', async () => {
    expect(await reqsView(dir, store)).toEqual([]);
    await put(ARTIFACT_PATHS.spec, { requirements: [{ id: 'R01', title: 'Đăng nhập', description: 'Email + mật khẩu', extra: 1 }, { id: 'R02', title: 'Giỏ hàng' }] });
    await put(ARTIFACT_PATHS.architecture, { modules: [{ id: 'auth', requirements: ['R01'] }] });
    await put(ARTIFACT_PATHS.tests, { tests: [{ scope: 'R01' }, { scope: 'R01' }, { scope: 'SEC' }] });
    expect(await reqsView(dir, store)).toEqual([
      { id: 'R01', title: 'Đăng nhập', desc: 'Email + mật khẩu', module: 'auth', part: null, order: 0, tests: 2 },
      { id: 'R02', title: 'Giỏ hàng', desc: '', module: null, part: null, order: 1, tests: 0 },
    ]);
  });

  it('đã dựng khung: phần build theo kế hoạch của khung (nền tảng giữ module auth, module có phần riêng, còn lại tích hợp)', async () => {
    const bp = assembleBlueprint({ ...ecommerceFixture, answers: {}, packVersion: '0.1.0' });
    await mkdir(join(dir, 'khung'), { recursive: true });
    await writeFile(join(dir, 'khung', 'blueprint.json'), JSON.stringify(bp));
    await put(ARTIFACT_PATHS.scaffold, { slug: 'shop', files: 1, counts: { requirements: 1, entities: 1, endpoints: 1, pages: 1, modules: 1 }, validator: { errors: 0, warnings: 0, issues: [] }, outDir: 'khung' });
    await put(ARTIFACT_PATHS.spec, { requirements: bp.requirements.map((r) => ({ id: r.id, title: r.title, description: r.description })) });
    await put(ARTIFACT_PATHS.architecture, { modules: bp.modules.map((m) => ({ id: m.id, requirements: m.requirements })) });
    const rows = await reqsView(dir, store);
    expect(rows).toHaveLength(bp.requirements.length);
    const auth = bp.modules.find((m) => m.id === 'auth')!;
    expect(rows.find((r) => r.id === auth.requirements[0])!.part).toBe('build-foundation');
    const parts = new Set(rows.map((r) => r.part));
    expect([...parts].every((p) => p === 'build-foundation' || p === 'build-integration' || /^build-module:/.test(p!))).toBe(true);
    // Thứ tự build: nền tảng trước module.
    const o = (p: string) => Math.min(...rows.filter((r) => r.part === p).map((r) => r.order));
    expect(o('build-foundation')).toBeLessThan(Math.min(...rows.filter((r) => r.part?.startsWith('build-module:')).map((r) => r.order)));
  });
});
