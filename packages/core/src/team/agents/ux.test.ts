import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { PageCheck, UiBrief } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import type { AgentContext, CallRequest } from '../types';
import { UX_PROMPTS } from '../ux/prompts';
import { drawKind, uxDirectionTask } from './ux';

const SKILLS = join(dirname(fileURLToPath(import.meta.url)), '../../../../../apps/extension/skills');
const brief: UiBrief = {
  projectName: 'Quán cà phê Mộc', systemType: 'Bán hàng', uiStyle: 'am-cung',
  roles: [{ code: 'ROLE-CUSTOMER', name: 'Khách', kind: 'customer' }],
  pages: [{ id: 'menu', name: 'Đặt món', role: 'ROLE-CUSTOMER', purpose: 'Chọn món và hẹn giờ lấy', requirements: ['R02'], fields: [] }],
  sample: {},
};
const html = (extra = '') => `<!doctype html><html lang="vi"><head><title>Đặt món · Quán cà phê Mộc</title></head><body><header>Quán cà phê Mộc</header><h1>Đặt món</h1><ul data-req="R02"><li><svg></svg>Cà phê 29.000đ</li></ul><button data-primary>Đặt</button>${extra}</body></html>`;

function setup(failFirst: boolean) {
  const uiDir = mkdtempSync(join(tmpdir(), 'ux-dir-'));
  const calls: CallRequest[] = [];
  const ctx: AgentContext = {
    runId: 'r', taskId: 'ux-direction', attempt: 1, level: 'normal', inputs: { uiBrief: brief }, feedback: [], openTicket: () => {},
    call: async (r) => {
      calls.push(r);
      if (r.promptVersion === UX_PROMPTS.direction) {
        const ids = [...r.user.matchAll(/"id":"([a-z-]+)"/g)].map((m) => m[1]);
        const dirs = [...new Set(ids)].filter((x) => x !== 'menu');
        return { text: JSON.stringify({ directions: dirs.map((id) => ({ id, idea: `Dải giờ lấy là nhân vật chính (${id})` })), recommended: dirs[0], reason: 'Khách mua mang đi cần thấy giờ lấy trước', keywords: ['cafe'] }), tokensIn: 1, tokensOut: 1, cacheHit: false };
      }
      return { text: `<notes>ok</notes>\n\`\`\`html\n${html(r.promptVersion === UX_PROMPTS.fix ? '<!-- da sua -->' : '')}\n\`\`\``, tokensIn: 1, tokensOut: 1, cacheHit: false };
    },
  };
  const seen = new Map<string, number>();
  const inspect = async (o: { htmlPath: string; outDir: string }): Promise<PageCheck> => {
    mkdirSync(o.outDir, { recursive: true });
    for (const n of ['desktop', 'mobile']) writeFileSync(join(o.outDir, `${n}-fold.jpg`), 'JPG');
    const n = (seen.get(o.htmlPath) ?? 0) + 1;
    seen.set(o.htmlPath, n);
    const fixed = readFileSync(o.htmlPath, 'utf8').includes('da sua');
    return { shots: [{ w: 1440, path: join(o.outDir, 'desktop-fold.jpg') }, { w: 390, path: join(o.outDir, 'mobile-fold.jpg') }], fails: failFirst && !fixed ? ['edge-text: chữ sát mép'] : [], warns: [], primaryAboveFold: true, consoleErrors: [] };
  };
  const task = uxDirectionTask({ topic: { name: brief.projectName, uiStyle: 'am-cung' }, skillsDir: SKILLS, uiDir, browser: 'edge.exe', inspect });
  return { uiDir, calls, ctx, task };
}

describe('drawKind', () => {
  it('loại hệ thống → loại sản phẩm của draw.mjs', () => {
    expect(drawKind('Bán hàng')).toBe('commerce');
    expect(drawKind('Phòng khám đặt lịch')).toBe('smb-admin');
    expect(drawKind('Quản lý tài chính cá nhân')).toBe('finance');
  });
});

describe('uxDirectionTask (FR-68)', () => {
  it('chia hướng bằng draw.mjs thật, vẽ trang đại diện mỗi hướng song song, ghi mockup, chọn hướng đề xuất', async () => {
    const s = setup(false);
    const d = await s.task.run(s.ctx);
    expect(d.directions.length).toBeGreaterThanOrEqual(1);
    expect(d.directions.length).toBeLessThanOrEqual(3);
    expect(d.directions.map((x) => x.id)).toContain(d.recommended);
    expect(d.pages).toHaveLength(d.directions.length);
    for (const p of d.pages) {
      expect(existsSync(join(s.uiDir, p.html))).toBe(true);
      expect(p.rounds).toBe(0);
    }
    expect(s.calls.filter((c) => c.promptVersion === UX_PROMPTS.page)).toHaveLength(d.directions.length);
    // Lịch sử draw.mjs nằm trong thư mục dự án, không ghi vào thư mục người dùng.
    expect(existsSync(join(s.uiDir, 'work', 'history.json'))).toBe(true);
    expect(s.task.gate?.(d, { uiBrief: brief })).toEqual([]);
  }, 120_000);

  it('cổng trượt thì gửi ảnh 1440 + 390 và danh sách lỗi cho AI sửa, tối đa 2 vòng', async () => {
    const s = setup(true);
    const d = await s.task.run(s.ctx);
    const fixes = s.calls.filter((c) => c.promptVersion === UX_PROMPTS.fix);
    expect(fixes).toHaveLength(d.directions.length);
    expect(fixes[0]!.images).toHaveLength(2);
    expect(fixes[0]!.user).toMatch(/edge-text/);
    expect(d.pages.every((p) => p.rounds === 1 && p.check.fails.length === 0)).toBe(true);
  }, 120_000);
});
