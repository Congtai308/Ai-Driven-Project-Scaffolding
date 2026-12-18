import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readStory, storyReport } from './story.js';

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'NGUYỄN CÔNG TÀI story '));
});
afterEach(() => rm(dir, { recursive: true, force: true }));

const put = async (p: string, data: unknown) => {
  await mkdir(dirname(p), { recursive: true });
  await writeFile(p, typeof data === 'string' ? data : JSON.stringify(data));
};
const art = (data: unknown, at: string) => ({ meta: { kind: 'x', owner: 'build', schemaVersion: 1, inputs: {}, hash: 'a'.repeat(64), runId: 'r', producedAt: at }, data });

describe('Story (M6): dòng thời gian thật của dự án', () => {
  it('lần chạy, cổng kiểm, phần build, tạm dừng; mới nhất trước; giả định thật trong DECISIONS.md (bỏ dòng mẫu)', async () => {
    const a = join(dir, '.aipso');
    await put(join(a, 'project.json'), { schemaVersion: 1, id: '11111111-1111-4111-8111-111111111111', name: 'Cà Phê Mộc', description: 'Web đặt món cho quán cà phê', aipsoVersion: '0.1.0', createdAt: '2026-12-06T00:00:00.000Z', steps: { analyze: 'done', design: 'done', scaffold: 'done', build: 'done' } });
    await put(join(a, 'design', 'scaffold.json'), art({ slug: 'q', files: 1, counts: { requirements: 1, entities: 1, endpoints: 1, pages: 1, modules: 1 }, validator: { errors: 0, warnings: 0, issues: [] }, outDir: 'q' }, '2026-12-06T01:05:00.000Z'));
    await put(join(dir, 'q', 'docs', 'TASKS.md'), '- [x] **T01 – a**\n');
    await put(join(dir, 'q', 'DECISIONS.md'), '## Giả định\n| ID | Task | Vấn đề | Quyết định | Căn cứ |\n|---|---|---|---|---|\n| D001 | T05 | Tài liệu không nói sắp xếp mặc định danh sách sản phẩm | Mới nhất trước (`createdAt desc`) | Best practice |\n| D002 | T04 | Giờ mở cửa | 07:00–21:00 | Đề không nói |\n');
    await put(join(a, 'runs', 'r1', 'run.json'), { id: 'r1', startedAt: '2026-12-06T01:00:00.000Z', finishedAt: '2026-12-06T01:02:00.000Z', status: 'paused', fromStep: 'analyze', tokensIn: 1, tokensOut: 1, pauseReason: 'review' });
    await put(join(a, 'runs', 'r1', 'steps.jsonl'), JSON.stringify({ at: '2026-12-06T01:01:00.000Z', step: 'analyze', gate: 'G1', passed: true, durationMs: 0, note: '' }));
    await put(join(a, 'runs', 'r2', 'steps.jsonl'), [
      { at: '2026-12-06T02:05:00.000Z', step: 'design', gate: 'G2', passed: true, durationMs: 300_000, note: '' },
      { at: '2026-12-06T02:15:00.000Z', step: 'build', gate: null, passed: true, durationMs: 600_000, note: '' },
      { at: '2026-12-06T02:19:00.000Z', step: 'build', gate: 'G4', passed: true, durationMs: 240_000, note: '' },
    ].map((x) => JSON.stringify(x)).join('\n'));
    await put(join(a, 'runs', 'r2', 'run.json'), { id: 'r2', startedAt: '2026-12-06T02:00:00.000Z', finishedAt: '2026-12-06T02:20:00.000Z', status: 'done', fromStep: 'design', tokensIn: 1000, tokensOut: 100 });
    await put(join(a, 'modules', 'orders', 'module.json'), art({ part: 'orders', tasks: ['T04'], commit: 'abcdef123', rounds: 1, g4: { passed: true, steps: [], hdsdMissing: [] }, mode: 'parallel', branch: 'mod/orders', reverted: [], assumptions: [], tokensIn: 1, tokensOut: 1 }, '2026-12-06T02:10:00.000Z'));

    const v = (await readStory(dir))!;
    expect(v.project).toBe('Cà Phê Mộc');
    expect(v.events.map((e) => e.at)).toEqual([...v.events.map((e) => e.at)].sort().reverse());
    const titles = v.events.map((e) => e.title);
    expect(titles[0]).toBe('Lần chạy xong');
    expect(titles).toContain('Module orders đạt G4');
    expect(titles).toContain('Cổng G1 đạt');
    expect(titles).toContain('Tạm dừng: chờ bạn duyệt');
    expect(v.events.find((e) => e.title === 'Module orders đạt G4')!.detail).toContain('abcdef1');
    expect(v.assumptions).toEqual(['Giờ mở cửa: 07:00–21:00']);
    expect(v.summary.tasksDone).toBe(1);
    // Lần chạy mới nhất trước, đánh số theo thứ tự bắt đầu; mốc build gắn vào lần chạy chứa nó; dừng chờ duyệt là "cần bạn".
    expect(v.runs.map((r) => [r.id, r.n, r.status])).toEqual([['r2', 2, 'done'], ['r1', 1, 'paused']]);
    expect(v.runs[0]!.minutes).toBe(20);
    expect(v.events.find((e) => e.title === 'Module orders đạt G4')!.runId).toBe('r2');
    expect(v.events.find((e) => e.title === 'Cổng G1 đạt')!.runId).toBe('r1');
    expect(v.events.filter((e) => e.needsYou).map((e) => e.title)).toEqual(['Tạm dừng: chờ bạn duyệt']);
    // Bản 4: mốc gắn bước (cổng theo bước, build → build); phút từng bước cộng durationMs của lần chạy mới nhất có bước đó.
    expect(v.events.find((e) => e.title === 'Cổng G1 đạt')!.step).toBe('analyze');
    expect(v.events.find((e) => e.title === 'Module orders đạt G4')!.step).toBe('build');
    // Bước 0 ms (lần chạy bỏ qua bước đã xong) không ghi đè thời gian thật.
    expect(v.stepMinutes).toEqual({ design: 5, build: 14 });
  });

  it('lần chạy của yêu cầu bổ sung: mốc ghi mã CR, nội dung yêu cầu và tóm tắt phần chênh (A2)', async () => {
    const a = join(dir, '.aipso');
    await put(join(a, 'project.json'), { schemaVersion: 1, id: '11111111-1111-4111-8111-111111111111', name: 'Tin tức', description: 'Web tin tức cho trường', aipsoVersion: '0.1.0', createdAt: '2026-12-06T00:00:00.000Z', steps: { analyze: 'done', design: 'done', scaffold: 'done', build: 'done' } });
    await put(join(a, 'requests', 'CR-01.json'), { id: 'CR-01', text: 'Thêm bình luận', createdAt: '2026-12-17T00:00:00.000Z', status: 'done', summary: { added: ['R42'], modified: [], removed: [], modules: ['comments'], pages: [], parts: [], files: [], notes: [] } });
    await put(join(a, 'runs', 'r9', 'run.json'), { id: 'r9', startedAt: '2026-12-17T01:00:00.000Z', finishedAt: '2026-12-17T01:30:00.000Z', status: 'done', fromStep: 'build', tokensIn: 1000, tokensOut: 200, cr: 'CR-01' });
    const v = (await readStory(dir))!;
    const titles = v.events.filter((e) => e.runId === 'r9').map((e) => `${e.title} | ${e.detail}`);
    expect(titles.some((t) => t.startsWith('Bắt đầu yêu cầu bổ sung CR-01 | Thêm bình luận'))).toBe(true);
    expect(titles.some((t) => t.startsWith('Yêu cầu bổ sung CR-01 xong') && t.includes('1.200 token') && t.includes('thêm R42'))).toBe(true);
  });

  it('thư mục không có dự án AIPSO: null', async () => {
    expect(await readStory(dir)).toBeNull();
  });
});

describe('storyReport (M6 Xuất báo cáo)', () => {
  it('Markdown có số liệu, thời gian từng bước đã đo, lần chạy theo thứ tự, mốc (thoát dấu |), giả định; kết thúc bằng LF', () => {
    const md = storyReport({
      project: 'Cà Phê Mộc',
      summary: { tasksDone: 6, tasksTotal: 6, g4Passed: 4, g4Total: 4, minutes: 16, tokens: 4_118_785, usd: null, valueUsd: 0, freshTokens: 0, retries: 1, interventions: 0 },
      events: [
        { at: '2026-12-06T07:00:00.000Z', kind: 'build', title: 'Tích hợp đạt G4', detail: 'a | b\nc', tone: 'pos', runId: 'r2', needsYou: false },
        { at: '2026-12-06T06:40:00.000Z', kind: 'pause', title: 'Tạm dừng: chờ bạn duyệt', detail: '', tone: 'warn', runId: 'r1', needsYou: true },
      ],
      assumptions: ['Giá: hiển thị 35.000 đ'],
      runs: [
        { id: 'r2', n: 2, startedAt: '2026-12-06T06:45:00.000Z', finishedAt: null, status: 'done', pauseReason: null, minutes: 16, tokens: 4_000_000 },
        { id: 'r1', n: 1, startedAt: '2026-12-06T06:38:00.000Z', finishedAt: null, status: 'paused', pauseReason: 'review', minutes: null, tokens: 100_000 },
      ],
      stepMinutes: { analyze: 0, build: 14 },
    });
    expect(md.startsWith('# Story · Cà Phê Mộc\n')).toBe(true);
    expect(md).toContain('- Task xong: 6/6 · 4/4 phần đạt G4');
    expect(md).toContain('- Token: 4.118.785');
    expect(md).toContain('- Build và chạy web: 14 phút');
    expect(md).not.toContain('Hiểu đề (Phân tích): 0');
    expect(md.indexOf('| 1 |')).toBeLessThan(md.indexOf('| 2 |'));
    expect(md).toContain('| a \\| b c |');
    expect(md).toContain('Tạm dừng: chờ bạn duyệt |  | có |');
    expect(md).toContain('- Giá: hiển thị 35.000 đ');
    expect(md.endsWith('\n')).toBe(true);
    expect(md).not.toContain('\r');
  });
});
