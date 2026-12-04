import { mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Answers, ARTIFACT_PATHS, STORE_PATHS, STORE_SCHEMA_VERSION } from '@aipco/contracts';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AipsoStore } from '../store/aipso-store.js';
import { approveDesign, readProjectView, saveM2 } from './view.js';

let dir: string;
let store: AipsoStore;
const now = new Date('2026-12-04T01:00:00.000Z');
const H = (c: string) => c.repeat(64);
const meta = (kind: string, hash: string) => ({ kind, owner: 'spec', schemaVersion: 1, inputs: {}, hash, runId: 'r1', producedAt: now.toISOString() });
const proposal = {
  slug: 'quan-ca-phe', systemType: 'Bán hàng', summary: 'Web đặt món', goal: 'Khách tự đặt món',
  features: [{ id: 'F01', name: 'Đặt món', description: 'Khách đặt món', module: 'orders', priority: 'Must' }],
  roadmap: [], questions: [{ id: 'Q1', question: 'Có thanh toán online?', why: '', options: ['Có', 'Không'], suggested: 'Không' }],
};

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'NGUYỄN CÔNG TÀI view '));
  store = new AipsoStore(dir);
  await store.init({ schemaVersion: STORE_SCHEMA_VERSION, id: '00000000-0000-4000-8000-000000000001', name: 'Quán cà phê', description: 'Web đặt món cho quán cà phê', aipsoVersion: '0.0.0', createdAt: now.toISOString(), steps: { analyze: 'pending', design: 'pending', scaffold: 'pending', build: 'pending' } });
});
afterEach(() => rm(dir, { recursive: true, force: true }));

describe('readProjectView, saveM2, approveDesign', () => {
  it('chưa chạy: chỉ có tên dự án, chưa có đề xuất', async () => {
    expect(await readProjectView(dir)).toMatchObject({ name: 'Quán cà phê', runMode: 'auto', proposal: null, designApproved: false, scaffold: null });
  });

  it('lưu lựa chọn M2 gắn với bản đề xuất, xóa bản chốt cũ', async () => {
    await store.writeJson(ARTIFACT_PATHS.proposal, { meta: meta('proposal', H('a')), data: proposal });
    await store.writeJson(ARTIFACT_PATHS.confirmed, { meta: meta('confirmed', H('b')), data: {} });
    await saveM2(dir, proposal.features as never, { Q1: 'Có' }, now);
    const v = await readProjectView(dir);
    expect(v?.proposal?.hash).toBe(H('a'));
    expect(v?.answers).toEqual({ Q1: 'Có' });
    expect(await store.readJson(STORE_PATHS.answers, Answers)).toMatchObject({ stackLocked: true, proposalHash: H('a') });
    await expect(stat(join(store.root, ARTIFACT_PATHS.confirmed))).rejects.toThrow();
  });

  it('chưa có đề xuất thì không lưu M2', async () => {
    await expect(saveM2(dir, proposal.features as never, {}, now)).rejects.toThrow('Chưa có đề xuất');
  });

  it('duyệt thiết kế gắn với mã băm thiết kế hiện tại', async () => {
    await expect(approveDesign(dir, now)).rejects.toThrow('Chưa có thiết kế');
    await store.writeJson(ARTIFACT_PATHS.design, { meta: meta('design', H('c')), data: {} });
    expect((await readProjectView(dir))?.designApproved).toBe(false);
    await approveDesign(dir, now);
    expect(await readProjectView(dir)).toMatchObject({ designHash: H('c'), designApproved: true });
  });
});
