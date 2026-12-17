import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { PageCheck, UiBrief, UiDoc } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import { uxDirectionTask, uxPagesChangeRun, uxPagesTask } from '../agents/ux';
import type { AgentContext, CallRequest } from '../types';
import { UX_PROMPTS } from '../ux/prompts';
import { CHANGE_PROMPTS } from './intake';

const SKILLS = join(dirname(fileURLToPath(import.meta.url)), '../../../../../apps/extension/skills');
const pg = (id: string, name: string, req: string, route: string) => ({ id, name, role: 'ROLE-CUSTOMER', purpose: name, requirements: [req], fields: [], route, spec: '', kind: 'page' as const });
const brief: UiBrief = { projectName: 'Quán cà phê Mộc', systemType: 'Bán hàng', uiStyle: 'am-cung', roles: [{ code: 'ROLE-CUSTOMER', name: 'Khách', kind: 'customer' }], pages: [pg('menu', 'Đặt món', 'R02', '/menu'), pg('lich-su', 'Lịch sử', 'R03', '/lich-su')], routes: [], sample: {} };
const brief2: UiBrief = { ...brief, pages: [...brief.pages, pg('binh-luan', 'Bình luận', 'R42', '/binh-luan')] };
const html = (title: string, req: string, price = '29.000đ') => `<!doctype html><html lang="vi"><head><title>${title} · Quán cà phê Mộc</title><link rel="stylesheet" href="shared.css"></head><body><header>Quán cà phê Mộc</header><h1>${title}</h1><ul data-req="${req}"><li><svg></svg>Cà phê ${price}</li></ul><button data-primary>Đặt</button></body></html>`;

function setup() {
  const uiDir = mkdtempSync(join(tmpdir(), 'ux-cr-'));
  const calls: CallRequest[] = [];
  let partsReply: unknown = null;
  const ctx = (inputs: Record<string, unknown>): AgentContext => ({
    runId: 'r', taskId: 'ux-pages', attempt: 1, pass: 0, level: 'normal', inputs, feedback: [], progress: () => {}, usage: () => {}, openTicket: () => {},
    call: async (r) => {
      calls.push(r);
      if (r.promptVersion === UX_PROMPTS.direction) {
        const ids = [...new Set([...r.user.matchAll(/"id":"([a-z-]+)","ten"/g)].map((m) => m[1]!))];
        return { text: JSON.stringify({ directions: ids.map((id) => ({ id, idea: `Ý ${id}` })), recommended: ids[0], reason: 'r', keywords: [] }), tokensIn: 1, tokensOut: 1, cacheHit: false };
      }
      if (r.promptVersion === UX_PROMPTS.critique) return { text: '{"score":8,"issues":[]}', tokensIn: 1, tokensOut: 1, cacheHit: false };
      if (r.promptVersion === UX_PROMPTS.guide) return { text: ['<notes>g</notes>', '```html', '<!doctype html><html><head><title>Quán cà phê Mộc</title><style id="shared">:root{--accent:#a33}</style></head><body><svg data-logo></svg></body></html>', '```'].join('\n'), tokensIn: 1, tokensOut: 1, cacheHit: false };
      if (r.promptVersion === CHANGE_PROMPTS.uiParts) return { text: JSON.stringify(partsReply), tokensIn: 1, tokensOut: 1, cacheHit: false };
      const page = JSON.parse(r.user.match(/<du_lieu>([\s\S]*?)<\/du_lieu>/)![1]!).trang as { name: string; requirements: string[] };
      return { text: `<notes>ok</notes>\n\`\`\`html\n${html(page.name, page.requirements[0]!, r.promptVersion === UX_PROMPTS.revise ? '40.000đ' : '29.000đ')}\n\`\`\``, tokensIn: 1, tokensOut: 1, cacheHit: false };
    },
  });
  const inspect = async (o: { outDir: string }): Promise<PageCheck> => {
    mkdirSync(o.outDir, { recursive: true });
    writeFileSync(join(o.outDir, 'desktop-fold.jpg'), 'JPG');
    return { shots: [{ w: 1440, path: join(o.outDir, 'desktop-fold.jpg') }], fails: [], warns: [], primaryAboveFold: true, consoleErrors: [] };
  };
  const o = { topic: { name: brief.projectName, uiStyle: 'am-cung' as const, autoUi: true }, skillsDir: SKILLS, uiDir, browser: 'edge.exe', inspect };
  return { o, ctx, calls, uiDir, setParts: (x: unknown) => (partsReply = x) };
}

describe('Sửa giao diện theo khối trong yêu cầu bổ sung', async () => {
  const s = setup();
  const dirs = await uxDirectionTask(s.o).run(s.ctx({ uiBrief: brief }));
  const approval = { direction: dirs.recommended };
  const prev = (await uxPagesTask(s.o, { uiRequests: [] }).run(s.ctx({ uiBrief: brief, uiDirection: dirs, uiApproval: approval }))) as UiDoc;
  const pathOf = (id: string) => join(s.uiDir, prev.pages.find((p) => p.id === id && p.direction === dirs.recommended)!.html);
  const lichSu = readFileSync(pathOf('lich-su'), 'utf8');

  it('chỉ khối được nêu: AI nhận đúng HTML khối đó, phần còn lại của trang giữ nguyên; trang mới vẽ thường; trang khác 0 lời gọi', async () => {
    s.calls.length = 0;
    s.setParts({ parts: [{ id: 'body-3', html: '<ul data-part="body-3" data-req="R02"><li><svg></svg>Cà phê 35.000đ</li></ul>' }], note: 'đổi giá' });
    const out = await uxPagesChangeRun(s.o, prev, [{ page: '/menu', parts: ['body-3'], wholePage: false }], 'Giá cà phê 35.000đ')(s.ctx({ uiBrief: brief2, uiDirection: dirs, uiApproval: approval }));
    const kinds = s.calls.map((c) => c.promptVersion);
    expect(kinds.filter((k) => k === CHANGE_PROMPTS.uiParts)).toHaveLength(1);
    expect(kinds.filter((k) => k === UX_PROMPTS.page)).toHaveLength(1);
    expect(kinds).not.toContain(UX_PROMPTS.revise);
    const sent = s.calls.find((c) => c.promptVersion === CHANGE_PROMPTS.uiParts)!.user;
    expect(sent).toContain('Cà phê 29.000đ');
    expect(sent).not.toContain('data-primary');
    const menu = readFileSync(pathOf('menu'), 'utf8');
    expect(menu).toContain('Cà phê 35.000đ');
    expect(menu).toContain('<button data-part="body-4" data-primary>Đặt</button>');
    expect(readFileSync(pathOf('lich-su'), 'utf8')).toBe(lichSu);
    expect(out.pages.filter((p) => p.direction === dirs.recommended).map((p) => p.id)).toEqual(['bo-nhan-dien', 'menu', 'lich-su', 'binh-luan']);
  });

  it('đổi bố cục cả trang (wholePage): sửa cả trang từ bản hiện tại', async () => {
    s.calls.length = 0;
    await uxPagesChangeRun(s.o, prev, [{ page: 'lich-su', parts: [], wholePage: true }], 'Làm lại trang lịch sử')(s.ctx({ uiBrief: brief, uiDirection: dirs, uiApproval: approval }));
    expect(s.calls.map((c) => c.promptVersion)).toEqual([UX_PROMPTS.revise]);
  });
});
