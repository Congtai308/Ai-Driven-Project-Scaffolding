import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { PageCheck, TeamEvent, TopicFile } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import { sha256, stableJson } from '../../util';
import { runTeam, type TeamOptions } from '../engine';
import { MemoryStore } from '../memory-store';
import type { CallRequest } from '../types';
import { UX_PROMPTS } from '../ux/prompts';
import { ANALYSIS_PROMPTS, CRITIC_PROMPTS, aipsoTasks, type TeamInput } from './index';
import { shopvn } from './team-fixture';

const SKILLS = join(dirname(fileURLToPath(import.meta.url)), '../../../../../apps/extension/skills');

/** Đề ShopVN (dữ liệu dựng ngược từ mẫu): AI giả cho phân tích, thiết kế và giao diện; draw.mjs chạy thật, bộ đo giả. */
function setup(o: { autoUi: boolean; uiChoice?: string | null; approvals?: object; uiDir?: string; ticketRound?: boolean }) {
  const { replies } = shopvn();
  if (o.ticketRound) {
    // Vòng 1 Phản biện thấy lỗ hổng nặng ở R02 → phiếu cho Spec; Spec viết lại câu chữ (dữ liệu khác nên Phản biện chạy lại).
    const spec = replies[ANALYSIS_PROMPTS.spec] as { requirements: { description: string }[] };
    let n = 0;
    replies[ANALYSIS_PROMPTS.spec] = () => (n++ === 0 ? spec : { ...spec, requirements: spec.requirements.map((r, i) => (i === 1 ? { ...r, description: `${r.description} (viết lại)` } : r)) });
    // Đề lớn chia lô (S2-79): lô chứa R02 viết lại từ lần thứ hai.
    const key = `${ANALYSIS_PROMPTS.spec}+${ANALYSIS_PROMPTS.specBatch}`;
    const batch = replies[key] as (u: string) => { requirements: { id: string; description: string }[] };
    let b = 0;
    replies[key] = (u: string) => {
      const out = batch(u);
      if (!out.requirements.some((r) => r.id === 'R02')) return out;
      return b++ === 0 ? out : { ...out, requirements: out.requirements.map((r) => (r.id === 'R02' ? { ...r, description: `${r.description} (viết lại)` } : r)) };
    };
    let k = 0;
    replies[CRITIC_PROMPTS.review] = () => (k++ === 0 ? { issues: [{ target: 'R02', kind: 'contradiction', severity: 'critical', owner: 'spec', message: 'R02 mâu thuẫn BR-01', suggestion: '' }] } : { issues: [] });
  }
  const topic: TopicFile = { name: 'ShopVN', description: 'Web bán hàng thời trang cho shop nhỏ', source: { kind: 'knowledge', system: 'Bán hàng' }, uiStyle: 'ban-hang', autoUi: o.autoUi };
  const uiDir = o.uiDir ?? mkdtempSync(join(tmpdir(), 'team-ux-'));
  const input: TeamInput = { projectId: '00000000-0000-4000-8000-000000000002', topic, docs: [], features: null, answers: null, runMode: 'auto', dirName: 'du-an', uiChoice: o.uiChoice ?? null, uiRequests: [] };
  const inspect = async (x: { outDir: string }): Promise<PageCheck> => {
    mkdirSync(x.outDir, { recursive: true });
    writeFileSync(join(x.outDir, 'desktop-fold.jpg'), 'JPG');
    return { shots: [{ w: 1440, path: join(x.outDir, 'desktop-fold.jpg') }], fails: [], warns: [], primaryAboveFold: true, consoleErrors: [] };
  };
  const tasks = aipsoTasks({ input, approvals: o.approvals ?? {}, writer: { write: async (f) => ({ written: f.size, skipped: [] }) }, ux: { skillsDir: SKILLS, uiDir, browser: 'edge.exe', inspect } });
  const calls: string[] = [];
  const llm: TeamOptions['llm'] = async (req: CallRequest) => {
    calls.push(req.promptVersion);
    if (req.promptVersion === UX_PROMPTS.direction) {
      const ids = [...new Set([...req.user.matchAll(/"id":"([a-z-]+)","ten"/g)].map((m) => m[1]!))];
      return { text: JSON.stringify({ directions: ids.map((id) => ({ id, idea: `Ý tưởng ${id}` })), recommended: ids[0], reason: 'Khách cần thấy món nhanh' }), tokensIn: 1, tokensOut: 1, cacheHit: false };
    }
    if (req.promptVersion === UX_PROMPTS.critique) return { text: '{"score":8,"issues":[]}', tokensIn: 1, tokensOut: 1, cacheHit: false };
    if (req.promptVersion === UX_PROMPTS.guide) return { text: ['<notes>g</notes>', '```html', '<!doctype html><html><head><title>ShopVN</title><style id="shared">:root{--accent:#a33}</style></head><body><svg data-logo></svg></body></html>', '```'].join('\n'), tokensIn: 1, tokensOut: 1, cacheHit: false };
    if (req.promptVersion.startsWith('ux-')) {
      const reqs = JSON.parse(req.user.match(/<du_lieu>([\s\S]*?)<\/du_lieu>/)![1]!).trang.requirements as string[];
      const html = `<!doctype html><html><head><title>ShopVN</title><link rel="stylesheet" href="shared.css"></head><body><header>ShopVN</header>${reqs.map((r) => `<div data-req="${r}"><svg></svg>29.000đ</div>`).join('')}<button data-primary>Đặt</button></body></html>`;
      return { text: `<notes>n</notes>\n\`\`\`html\n${html}\n\`\`\``, tokensIn: 1, tokensOut: 1, cacheHit: false };
    }
    const raw = replies[req.promptVersion];
    const r = typeof raw === 'function' ? (raw as (u: string) => unknown)(req.user) : raw;
    if (!r) throw new Error(`Không có trả lời giả cho ${req.promptVersion}`);
    return { text: JSON.stringify(r), tokensIn: 1, tokensOut: 1, cacheHit: false };
  };
  return { tasks, llm, calls, uiDir };
}

async function go(x: ReturnType<typeof setup>, store: MemoryStore) {
  const events: TeamEvent[] = [];
  const res = await runTeam({ runId: 'r1', tasks: x.tasks, store, clock: { now: () => 0, sleep: async () => {} }, llm: x.llm, budget: { maxAttemptsPerTask: 3 }, onEvent: (e) => events.push(e) });
  return { res, events };
}

describe('đội Agent có Agent UX/UI (FR-68, FR-69)', () => {
  it('dừng ở M11 chọn hướng (cả khi "Agent tự quyết"); dựng khung chạy song song lúc chờ (S2-80), duyệt giao diện xong thì xong', async () => {
    const store = new MemoryStore();
    const a = setup({ autoUi: false });
    const first = await go(a, store);
    expect(first.res).toMatchObject({ status: 'paused', pauseReason: 'review' });
    expect(first.events.find((e) => e.kind === 'pause')).toMatchObject({ screen: 'M11' });
    expect(store.files.has('design/architecture.json')).toBe(true);
    // Khung không dùng giao diện: dựng xong trong lúc người dùng còn ở M11 (build mới chờ "Duyệt giao diện").
    expect(store.files.has('design/scaffold.json')).toBe(true);
    const dirs = JSON.parse(store.files.get('design/ui/directions.json')!).data;

    const b = setup({ autoUi: false, uiChoice: dirs.recommended, uiDir: a.uiDir });
    const second = await go(b, store);
    expect(second.events.find((e) => e.kind === 'pause')).toMatchObject({ screen: 'M11' });
    const ui = JSON.parse(store.files.get('design/ui/ui.json')!).data;
    expect(ui.chosen).toBe(dirs.recommended);
    expect(readFileSync(join(a.uiDir, 'index.html'), 'utf8')).toContain('ShopVN');

    const c = setup({ autoUi: false, uiChoice: dirs.recommended, uiDir: a.uiDir, approvals: { ui: { hash: sha256(stableJson(ui)), approvedAt: '2026-12-05T00:00:00.000Z' } } });
    const third = await go(c, store);
    expect(third.res.status).toBe('done');
    expect(store.files.has('design/scaffold.json')).toBe(true);
  }, 300_000);

  it('"Tự dùng giao diện đề xuất": chạy một mạch; Phản biện gửi phiếu, Spec viết lại câu chữ thì UX/UI chỉ vẽ một lần sau khi phân tích ổn định', async () => {
    const store = new MemoryStore();
    const a = setup({ autoUi: true, ticketRound: true });
    const run = await go(a, store);
    expect(run.res.status).toBe('done');
    // Spec chạy hai lần, mỗi lần 2 lô (đề 41 chức năng).
    expect(a.calls.filter((c) => c === `${ANALYSIS_PROMPTS.spec}+${ANALYSIS_PROMPTS.specBatch}`)).toHaveLength(4);
    const dirs = JSON.parse(store.files.get('design/ui/directions.json')!).data;
    expect(a.calls.filter((c) => c === UX_PROMPTS.direction)).toHaveLength(1);
    // Tự dùng đề xuất: chỉ vẽ trang đại diện của hướng đề xuất (L-23), rồi các trang còn lại của hướng đó.
    expect(dirs.pages.map((p: { direction: string }) => p.direction)).toEqual([dirs.recommended]);
    expect(a.calls.filter((c) => c === UX_PROMPTS.page).length).toBe(JSON.parse(store.files.get('design/ui/brief.json')!).data.pages.length);
  }, 300_000);
});
