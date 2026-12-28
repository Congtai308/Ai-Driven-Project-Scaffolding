import { DESIGN_PROMPTS } from '../design/by-module';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { gitMerge3, planKhungPatch } from './khung-patch';

const merge = gitMerge3(mkdtempSync(join(tmpdir(), 'merge3-')));
const lines = (...xs: string[]) => `${xs.join('\n')}\n`;

describe('Vá khung ghép 3 bên (yêu cầu bổ sung)', () => {
  it('Merge3 bằng git: sửa ở chỗ khác nhau thì ghép sạch giữ cả hai; cùng dòng thì xung đột', async () => {
    const base = lines('a', 'b', 'c', 'd', 'e');
    const clean = await merge(base, lines('a', 'B người dùng', 'c', 'd', 'e'), lines('a', 'b', 'c', 'd', 'E mới'));
    expect(clean).toEqual({ text: lines('a', 'B người dùng', 'c', 'd', 'E mới'), conflict: false });
    const bad = await merge(base, lines('a', 'X', 'c', 'd', 'e'), lines('a', 'Y', 'c', 'd', 'e'));
    expect(bad.conflict).toBe(true);
  });

  it('luật vá: không ai sửa → bản mới; người dùng đã sửa → ghép; xung đột → không ghi; file mới → tạo; file chỉ có ở bản cũ → để nguyên', async () => {
    const oldFiles = new Map([
      ['a.ts', lines('1', '2', '3', '4', '5')],
      ['b.ts', lines('x', 'y', 'z', 'w')],
      ['c.ts', lines('k')],
      ['gone.ts', lines('cũ')],
      ['same.ts', lines('giữ')],
    ]);
    const newFiles = new Map([
      ['a.ts', lines('1', '2', '3', '4', '5 mới')],
      ['b.ts', lines('x', 'Y mới', 'z', 'w')],
      ['c.ts', lines('k mới')],
      ['new.ts', lines('mới')],
      ['same.ts', lines('giữ')],
      ['DECISIONS.md', 'mới'],
    ]);
    const disk: Record<string, string> = {
      'a.ts': lines('1 người dùng', '2', '3', '4', '5'),
      'b.ts': lines('x', 'Y người dùng', 'z', 'w'),
      'c.ts': lines('k'),
      'gone.ts': lines('cũ'),
      'same.ts': lines('giữ', 'người dùng thêm'),
      'DECISIONS.md': 'nhật ký build',
    };
    const plan = await planKhungPatch({ oldFiles, newFiles, read: (p) => disk[p] ?? null, merge });
    expect(plan.writes.get('a.ts')).toBe(lines('1 người dùng', '2', '3', '4', '5 mới'));
    expect(plan.writes.has('b.ts')).toBe(false);
    expect(plan.conflicts).toEqual(['b.ts']);
    expect(plan.writes.get('c.ts')).toBe(lines('k mới'));
    expect(plan.writes.get('new.ts')).toBe(lines('mới'));
    expect(plan.created).toEqual(['new.ts']);
    expect(plan.writes.has('gone.ts')).toBe(false);
    expect(plan.writes.has('same.ts')).toBe(false);
    expect(plan.writes.has('DECISIONS.md')).toBe(false);
  });

  it('TASKS.md: lấy bản mới, giữ dấu tick của task đã xong', async () => {
    const old = lines('# Task', '- [ ] **T01 – Cài**', '- [ ] **T04 – Module a**', '- [ ] **T05 – Tích hợp**');
    const nw = lines('# Task', '- [ ] **T01 – Cài**', '- [ ] **T04 – Module a**', '- [ ] **T05 – Module b**', '- [ ] **T06 – Tích hợp**');
    const cur = lines('# Task', '- [x] **T01 – Cài**', '- [x] **T04 – Module a**', '- [x] **T05 – Tích hợp**');
    const plan = await planKhungPatch({ oldFiles: new Map([['docs/TASKS.md', old]]), newFiles: new Map([['docs/TASKS.md', nw]]), read: () => cur, merge, done: ['T01', 'T04'] });
    expect(plan.writes.get('docs/TASKS.md')).toBe(lines('# Task', '- [x] **T01 – Cài**', '- [x] **T04 – Module a**', '- [ ] **T05 – Module b**', '- [ ] **T06 – Tích hợp**'));
  });
});

describe('scaffoldChangeRun trên khung ShopVN', async () => {
  const { generatePackage } = await import('../../generate');
  const { crFixture } = await import('./cr-fixture');
  const { patchDesignRun } = await import('./patch-design');
  const { scaffoldChangeRun } = await import('./khung-patch');
  const f = await crFixture();
  const design = await patchDesignRun({ prev: f.prev, prevSpec: f.spec, prevDomain: f.inputs.domain, prevBp: f.prevBp, input: f.changed })(f.ctxWith(f.inputs2, { [DESIGN_PROMPTS.api]: { endpoints: [f.ep] }, [DESIGN_PROMPTS.ui]: { pages: [f.page] } }).ctx);
  const prefix = `${f.prevBp.project.slug}/`;

  it('khung có sẵn (đã build, người dùng sửa router) được vá: thêm trang mới, giữ sửa của người dùng, giữ tick, không ghi báo cáo cũ', async () => {
    const disk = new Map([...generatePackage(f.prevBp).files].map(([p, c]) => [`${prefix}${p}`, c]));
    const router = `${prefix}frontend/src/router.tsx`;
    disk.set(router, `// sửa của người dùng\n${disk.get(router)!}`);
    disk.set(`${prefix}docs/TASKS.md`, disk.get(`${prefix}docs/TASKS.md`)!.replace('- [ ] **T01', '- [x] **T01'));
    disk.set(`${prefix}BAO-CAO-KHUNG.md`, 'báo cáo cũ');
    const writes = new Map<string, string>();
    const run = scaffoldChangeRun({
      input: f.changed, prevBp: f.prevBp, merge: gitMerge3(mkdtempSync(join(tmpdir(), 'merge3-'))), done: ['T01'],
      read: (p) => disk.get(p) ?? null,
      writer: { write: async (m) => { for (const [k, v] of m) { writes.set(k, v); disk.set(k, v); } return { written: m.size, skipped: [] }; } },
    });
    const report = await run(f.ctxWith({ ...f.inputs2, design }).ctx);
    expect(report.validator.issues.filter((x) => x.startsWith('Xung đột'))).toEqual([]);
    expect(disk.get(router)).toContain('// sửa của người dùng');
    expect(disk.get(router)).toContain('/binh-luan');
    expect(disk.get(`${prefix}docs/TASKS.md`)).toContain('- [x] **T01');
    expect(writes.has(`${prefix}BAO-CAO-KHUNG.md`)).toBe(false);
    expect([...writes.keys()].some((k) => k.includes('modules/comments/'))).toBe(true);
    // File khung không đổi giữa hai bản thì không ghi lại.
    expect(writes.has(`${prefix}package.json`)).toBe(false);
  });

  it('file người dùng viết lại hẳn: xung đột, không ghi đè; bản mới của AIPSO đặt ở thư mục xung đột', async () => {
    const disk = new Map([...generatePackage(f.prevBp).files].map(([p, c]) => [`${prefix}${p}`, c]));
    const router = `${prefix}frontend/src/router.tsx`;
    disk.set(router, 'export const router = null; // người dùng viết lại\n');
    const writes = new Map<string, string>();
    const run = scaffoldChangeRun({
      input: f.changed, prevBp: f.prevBp, merge: gitMerge3(mkdtempSync(join(tmpdir(), 'merge3-'))), done: [], conflictDir: 'docs/build/CR-01/xung-dot',
      read: (p) => disk.get(p) ?? null,
      writer: { write: async (m) => { for (const [k, v] of m) writes.set(k, v); return { written: m.size, skipped: [] }; } },
    });
    const report = await run(f.ctxWith({ ...f.inputs2, design }).ctx);
    expect(report.validator.issues).toContain('Xung đột ghép: frontend/src/router.tsx');
    expect(writes.has(router)).toBe(false);
    expect(writes.get(`${prefix}docs/build/CR-01/xung-dot/frontend/src/router.tsx`)).toContain('/binh-luan');
  });
});
