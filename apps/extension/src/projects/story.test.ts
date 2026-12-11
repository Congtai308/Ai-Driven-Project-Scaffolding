import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readStory } from './story.js';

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
    expect(v.stepMinutes).toEqual({ analyze: 0, design: 5, build: 14 });
  });

  it('thư mục không có dự án AIPSO: null', async () => {
    expect(await readStory(dir)).toBeNull();
  });
});
