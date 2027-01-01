import { mkdtemp, readFile, rm, writeFile, mkdir, utimes } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { ARTIFACT_PATHS, STORE_PATHS, STORE_SCHEMA_VERSION, type ProjectFile } from '@aipco/contracts';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AipsoStore } from '../store/aipso-store.js';
import { fsScaffoldWriter, loadTeamInput, MAX_ATTEMPTS_PER_TASK, safeRel } from './team-input.js';

let dir: string;
let store: AipsoStore;
const project: ProjectFile = {
  schemaVersion: STORE_SCHEMA_VERSION,
  id: '00000000-0000-4000-8000-000000000001',
  name: 'Quán cà phê',
  description: 'Web đặt món cho quán cà phê nhỏ',
  aipsoVersion: '0.0.0',
  createdAt: '2026-12-04T00:00:00.000Z',
  steps: { analyze: 'pending', design: 'pending', scaffold: 'pending', build: 'pending' },
};
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'NGUYỄN CÔNG TÀI input '));
  store = new AipsoStore(dir);
  await store.init(project);
});
afterEach(() => rm(dir, { recursive: true, force: true }));

describe('loadTeamInput', () => {
  it('đọc đề tài, tài liệu (chuyển sang văn bản có vị trí, ghi input/sources/), cách chạy và ngân sách', async () => {
    await store.writeJson(STORE_PATHS.topic, { name: 'Quán cà phê', description: 'Web đặt món cho quán cà phê nhỏ', source: { kind: 'docs', files: ['SRS.md', 'PRD.docx'] }, uiStyle: 'am-cung', autoUi: true });
    await mkdir(join(store.root, STORE_PATHS.docs), { recursive: true });
    await writeFile(join(store.root, STORE_PATHS.docs, 'SRS.md'), '# Đặt món\nKhách đặt món tại bàn.');
    await store.writeJson(STORE_PATHS.runOptions, { runMode: 'review', budgetTokens: 500000, budgetMinutes: 30, workers: 3, buildAfterScaffold: false });
    const r = await loadTeamInput(store, project);
    expect(r.input.docs.map((d) => [d.name, d.blocks.length, d.problem ?? ''])).toEqual([
      ['SRS.md', 2, ''],
      // Có trong danh sách nhưng thiếu file: báo người dùng, không làm hỏng lần chạy.
      ['PRD.docx', 0, 'PRD.docx: không đọc được tài liệu. Kiểm tra file có mở được không rồi đưa lại.'],
    ]);
    // Bản văn bản có vị trí (UC-20 hậu điều kiện).
    expect(await readFile(join(store.root, 'input', 'sources', 'SRS.md.md'), 'utf8')).toBe('# ⟦dòng 1⟧ Đặt món\n⟦dòng 2⟧ Khách đặt món tại bàn.');
    expect(r.input.runMode).toBe('review');
    expect(r.budget).toEqual({ maxTokens: 500000, maxMs: 30 * 60_000, maxAttemptsPerTask: MAX_ATTEMPTS_PER_TASK });
    expect(r.approvals).toEqual({});
    expect(r.input.answers).toBeNull();
    // Tên thư mục dự án: trùng tên dự án thì khung ghi thẳng vào đó (không lồng thư mục con).
    expect(r.input.dirName).toBe(basename(dir));
  });

  it('đã trích xuất và tài liệu không sửa sau đó: giữ kết quả trích xuất cũ; sửa tài liệu hoặc đổi danh sách file thì trích lại', async () => {
    await store.writeJson(STORE_PATHS.topic, { name: 'Quán cà phê', description: 'Web đặt món cho quán cà phê nhỏ', source: { kind: 'docs', files: ['SRS.md'] }, uiStyle: 'am-cung', autoUi: true });
    await mkdir(join(store.root, STORE_PATHS.docs), { recursive: true });
    const doc = join(store.root, STORE_PATHS.docs, 'SRS.md');
    await writeFile(doc, '# Đặt món\nKhách đặt món tại bàn.');
    await utimes(doc, new Date('2026-12-10T00:00:00Z'), new Date('2026-12-10T00:00:00Z'));
    const data = { items: [], conflicts: [], sources: [{ file: 'SRS.md', blocks: 2, parts: 1 }] };
    const meta = { kind: 'extracted', owner: 'extract', schemaVersion: 1, inputs: {}, hash: 'a'.repeat(64), runId: 'r1', producedAt: '2026-12-11T00:00:00.000Z' };
    await store.writeJson(ARTIFACT_PATHS.extracted, { meta, data });
    expect((await loadTeamInput(store, project)).input.keepExtracted).toEqual(data);
    // Tài liệu sửa sau lần trích xuất: trích lại.
    await utimes(doc, new Date('2026-12-12T00:00:00Z'), new Date('2026-12-12T00:00:00Z'));
    expect((await loadTeamInput(store, project)).input.keepExtracted).toBeNull();
    // Thêm file tài liệu mới: trích lại.
    await utimes(doc, new Date('2026-12-10T00:00:00Z'), new Date('2026-12-10T00:00:00Z'));
    await store.writeJson(STORE_PATHS.topic, { name: 'Quán cà phê', description: 'Web đặt món cho quán cà phê nhỏ', source: { kind: 'docs', files: ['SRS.md', 'PRD.md'] }, uiStyle: 'am-cung', autoUi: true });
    expect((await loadTeamInput(store, project)).input.keepExtracted).toBeNull();
    // File kết quả hỏng: trích lại, không làm hỏng lần chạy.
    await writeFile(join(store.root, ARTIFACT_PATHS.extracted), '{hong');
    expect((await loadTeamInput(store, project)).input.keepExtracted).toBeNull();
  });

  it('ngân sách để trống thì không giới hạn token và thời gian', async () => {
    await store.writeJson(STORE_PATHS.topic, { name: 'Quán cà phê', description: 'Web đặt món cho quán cà phê nhỏ', source: { kind: 'knowledge', system: 'Bán hàng' }, uiStyle: 'am-cung', autoUi: true });
    await store.writeJson(STORE_PATHS.runOptions, { runMode: 'auto', budgetTokens: null, budgetMinutes: null, workers: 3, buildAfterScaffold: false });
    expect((await loadTeamInput(store, project)).budget).toEqual({ maxAttemptsPerTask: MAX_ATTEMPTS_PER_TASK });
  });

  it('M11: đọc hướng giao diện đã chọn và các yêu cầu sửa; chưa có thì null và rỗng', async () => {
    await store.writeJson(STORE_PATHS.topic, { name: 'Quán cà phê', description: 'Web đặt món cho quán cà phê nhỏ', source: { kind: 'knowledge', system: 'Bán hàng' }, uiStyle: 'am-cung', autoUi: false });
    expect((await loadTeamInput(store, project)).input).toMatchObject({ uiChoice: null, uiRequests: [] });
    await store.writeJson(STORE_PATHS.uiChoice, { direction: 'achromatic-ledger' });
    await store.appendJsonl(STORE_PATHS.uiRequests, { text: 'Nút đặt to hơn', at: '2026-12-05T00:00:00.000Z' });
    await store.appendJsonl(STORE_PATHS.uiRequests, { text: 'Thêm ảnh món', at: '2026-12-05T00:01:00.000Z' });
    expect((await loadTeamInput(store, project)).input).toMatchObject({ uiChoice: 'achromatic-ledger', uiRequests: ['Nút đặt to hơn', 'Thêm ảnh món'] });
  });

  it('Yêu cầu bổ sung đã áp (input/changes.json): có thì đọc vào changes; chưa có thì không có khóa', async () => {
    await store.writeJson(STORE_PATHS.topic, { name: 'Quán cà phê', description: 'Web đặt món cho quán cà phê nhỏ', source: { kind: 'knowledge', system: 'Bán hàng' }, uiStyle: 'am-cung', autoUi: false });
    expect('changes' in (await loadTeamInput(store, project)).input).toBe(false);
    await store.writeJson(STORE_PATHS.changes, { changes: [{ id: 'CR-01', text: 'Thêm bình luận', kind: 'feature' }] });
    expect((await loadTeamInput(store, project)).input.changes).toEqual([{ id: 'CR-01', text: 'Thêm bình luận', kind: 'feature' }]);
  });
});

describe('theo giao diện trong SRS (S2-134)', () => {
  const SRS = '# SRS\n\n## Giao diện\n\n| Thành phần | Giá trị |\n|---|---|\n| Màu nền | #f5f6f8 |\n| Màu chữ | #0c1a33 |\n| Màu thương hiệu | #1550ff |\n';

  it('chỉ đọc khi dự án chọn phong cách đó; màu đã đổi ở M11 đọc từ input/ui-colors.json', async () => {
    const topic = { name: 'Web', description: 'Web bán tài khoản số', source: { kind: 'docs', files: ['SRS.md'] }, uiStyle: 'ban-hang', autoUi: false } as const;
    await mkdir(join(store.root, 'input/docs'), { recursive: true });
    await writeFile(join(store.root, 'input/docs/SRS.md'), SRS);
    await store.writeJson('input/topic.json', topic);
    const off = (await loadTeamInput(store, project)).input;
    expect('srsDesign' in off).toBe(false);
    expect('uiColors' in off).toBe(false);
    await store.writeJson('input/topic.json', { ...topic, webStyle: 'srs' });
    await store.writeJson('input/ui-colors.json', { accent: '#00aa55', bad: 'x' });
    const on = (await loadTeamInput(store, project)).input;
    expect(on.srsDesign?.colors.accent).toBe('#1550ff');
    expect(on.uiColors).toEqual({ accent: '#00aa55' });
  });
});

describe('fsScaffoldWriter', () => {
  it('chặn đường dẫn ra ngoài dự án, vào .aipso/ và .git/', () => {
    expect(safeRel('../x.txt')).toBeNull();
    expect(safeRel('C:/Windows/x')).toBeNull();
    expect(safeRel('/etc/passwd')).toBeNull();
    expect(safeRel('.aipso/project.json')).toBeNull();
    expect(safeRel('.git/config')).toBeNull();
    expect(safeRel('backend/src/main.ts')).toBe('backend/src/main.ts');
  });

  it('không ghi đè file người dùng; file AIPSO ghi lần trước thì cập nhật', async () => {
    await writeFile(join(dir, 'README.md'), 'của tôi');
    const w = fsScaffoldWriter(dir, store);
    const first = await w.write(new Map([['README.md', 'khung'], ['PROMPT.md', 'v1'], ['../ngoai.txt', 'x']]));
    expect(first).toEqual({ written: 1, skipped: ['../ngoai.txt', 'README.md'] });
    expect(await readFile(join(dir, 'README.md'), 'utf8')).toBe('của tôi');
    const second = await w.write(new Map([['PROMPT.md', 'v2']]));
    expect(second).toEqual({ written: 1, skipped: [] });
    expect(await readFile(join(dir, 'PROMPT.md'), 'utf8')).toBe('v2');
  });

  it('khung và test ghi riêng không mất quyền ghi đè của nhau; spec test cũ AIPSO đã ghi thì xóa, file người dùng không đụng (S2-83)', async () => {
    const w = fsScaffoldWriter(dir, store);
    await w.write(new Map([['k/PROMPT.md', 'v1']]));
    await w.write(new Map([['k/acceptance/api/r01.api.spec.ts', 'a'], ['k/acceptance/api/r02.api.spec.ts', 'b']]));
    // Dựng lại khung sau khi đã ghi test: PROMPT.md vẫn ghi đè được, spec vẫn của AIPSO.
    expect(await w.write(new Map([['k/PROMPT.md', 'v2']]))).toEqual({ written: 1, skipped: [] });
    await mkdir(join(dir, 'k', 'acceptance', 'e2e'), { recursive: true });
    await writeFile(join(dir, 'k', 'acceptance', 'e2e', 'cua-toi.spec.ts'), 'x');
    const gone = await w.prune!('k/acceptance/', new Set(['k/acceptance/api/r01.api.spec.ts']), (p) => p.endsWith('.spec.ts'));
    expect(gone).toEqual(['k/acceptance/api/r02.api.spec.ts']);
    expect(existsSync(join(dir, 'k', 'acceptance', 'api', 'r02.api.spec.ts'))).toBe(false);
    expect(existsSync(join(dir, 'k', 'acceptance', 'e2e', 'cua-toi.spec.ts'))).toBe(true);
    expect(await w.write(new Map([['k/acceptance/api/r01.api.spec.ts', 'a2']]))).toEqual({ written: 1, skipped: [] });
  });
});

describe('loadTeamInput: chỉ mục khai trong SRS (S2-142)', () => {
  it('có mục "Chỉ mục" thì thêm srsIndexes; không có thì không thêm khóa', async () => {
    await store.writeJson(STORE_PATHS.topic, { name: 'Quán cà phê', description: 'Web đặt món cho quán cà phê nhỏ', source: { kind: 'docs', files: ['SRS.md'] }, uiStyle: 'am-cung', autoUi: true });
    await mkdir(join(store.root, STORE_PATHS.docs), { recursive: true });
    const doc = join(store.root, STORE_PATHS.docs, 'SRS.md');
    await writeFile(doc, '# Đặt món\nKhách đặt món tại bàn.');
    expect('srsIndexes' in (await loadTeamInput(store, project)).input).toBe(false);
    await writeFile(doc, '## Chỉ mục\n\n| Bảng | Chỉ mục |\n|---|---|\n| ENT-ORDER | status+createdAt |\n');
    expect((await loadTeamInput(store, project)).input.srsIndexes).toEqual([{ entity: 'ENT-ORDER', fields: ['status', 'createdAt'] }]);
  });
});
