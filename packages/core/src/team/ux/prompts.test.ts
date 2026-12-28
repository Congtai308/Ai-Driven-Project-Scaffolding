import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { AIPSO_RULES, UX_PROMPTS, uxSystem } from './prompts';
import { UI_PLAYBOOK } from './ui-playbook';

/** Thư mục skill giả: mỗi file chỉ một dòng đánh dấu để kiểm bước nào nạp file nào. */
let dir = '';
const FILES = [
  'taste/SKILL.md',
  'taste/references/app-screens.md',
  'taste/references/layout.md',
  'taste/references/type.md',
  'taste/references/colour.md',
  'taste/references/imagery.md',
  'taste/references/copy.md',
  'taste/references/motion.md',
  'taste/references/critique.md',
  'taste/references/tells.md',
  'frontend-design/SKILL.md',
  'web-quality/accessibility/SKILL.md',
];
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'ux-skills-'));
  for (const f of FILES) {
    mkdirSync(dirname(join(dir, f)), { recursive: true });
    writeFileSync(join(dir, f), `@@${f}@@`);
  }
});

const has = (s: string, f: string) => s.includes(`@@${f}@@`);
const base = { kind: 'app' as const, projectName: 'Quán cà phê Mộc', kb: 'KB: warm cozy cafe' };

describe('uxSystem (skill theo từng bước, mục 4c)', () => {
  it('bước vẽ màn ứng dụng: taste SKILL + app-screens + frontend-design + quy tắc AIPSO + tên dự án + kết quả tra cứu', () => {
    const s = uxSystem('page', { ...base, skillsDir: dir });
    for (const f of ['taste/SKILL.md', 'taste/references/app-screens.md', 'frontend-design/SKILL.md']) expect(has(s, f), f).toBe(true);
    expect(has(s, 'taste/references/layout.md')).toBe(false);
    expect(s).toContain(AIPSO_RULES);
    expect(s).toContain('Quán cà phê Mộc');
    expect(s).toContain('KB: warm cozy cafe');
    expect(s).toMatch(/<notes>/);
    expect(s).toMatch(/```html/);
  });

  it('skill giao diện AIPSO (L-55) đi cùng bước vẽ, bộ nhận diện, sửa; không gửi ở bước chấm và chọn hướng', () => {
    for (const step of ['page', 'guide', 'fix', 'revise'] as const) expect(uxSystem(step, { ...base, skillsDir: dir }), step).toContain(UI_PLAYBOOK);
    for (const step of ['critique', 'direction'] as const) expect(uxSystem(step, { ...base, skillsDir: dir }), step).not.toContain(UI_PLAYBOOK);
  });

  it('bước vẽ trang web (S2-80): layout, type, colour, imagery, copy của taste thay cho app-screens', () => {
    const s = uxSystem('page', { ...base, kind: 'page', skillsDir: dir });
    for (const f of ['taste/SKILL.md', 'taste/references/layout.md', 'taste/references/type.md', 'taste/references/colour.md', 'taste/references/imagery.md', 'taste/references/copy.md', 'frontend-design/SKILL.md']) expect(has(s, f), f).toBe(true);
    expect(has(s, 'taste/references/app-screens.md')).toBe(false);
  });

  it('bước Bộ nhận diện: type, colour, motion; yêu cầu <style id="shared"> và logo data-logo', () => {
    const s = uxSystem('guide', { ...base, kind: 'page', skillsDir: dir });
    for (const f of ['taste/SKILL.md', 'taste/references/type.md', 'taste/references/colour.md', 'taste/references/motion.md', 'frontend-design/SKILL.md']) expect(has(s, f), f).toBe(true);
    expect(s).toContain('<style id="shared">');
    expect(s).toContain('data-logo');
  });

  it('bước chấm thẩm mỹ: chỉ critique + tells (gọn token), trả JSON, không HTML', () => {
    const page = uxSystem('critique', { ...base, kind: 'page', skillsDir: dir });
    for (const f of ['taste/references/critique.md', 'taste/references/tells.md']) expect(has(page, f), f).toBe(true);
    expect(has(page, 'taste/references/app-screens.md')).toBe(false);
    expect(has(uxSystem('critique', { ...base, skillsDir: dir }), 'taste/references/app-screens.md')).toBe(false);
    expect(page).not.toMatch(/```html/);
  });

  it('bước tự rà: taste SKILL + critique + tells + accessibility, không gửi lại app-screens', () => {
    const s = uxSystem('fix', { ...base, skillsDir: dir });
    for (const f of ['taste/SKILL.md', 'taste/references/critique.md', 'taste/references/tells.md', 'web-quality/accessibility/SKILL.md']) expect(has(s, f), f).toBe(true);
    expect(has(s, 'taste/references/app-screens.md')).toBe(false);
    expect(s).toContain(AIPSO_RULES);
  });

  it('bước sửa theo yêu cầu: như tự rà, nói rõ chỉ sửa phần đổi và yêu cầu người dùng là dữ liệu', () => {
    const s = uxSystem('revise', { ...base, skillsDir: dir });
    expect(has(s, 'taste/references/critique.md')).toBe(true);
    expect(s).toMatch(/<replace><old>/);
    // Bước tự sửa cũng trả khối vá (ít token ra hơn viết lại cả trang).
    expect(uxSystem('fix', { ...base, skillsDir: dir })).toMatch(/<replace><old>/);
    expect(s).toMatch(/yêu cầu[^\n]*dữ liệu/i);
  });

  it('bước chọn hướng: không nạp nguyên văn skill lớn, chỉ kết quả tra cứu', () => {
    const s = uxSystem('direction', { ...base, skillsDir: dir });
    expect(has(s, 'taste/references/app-screens.md')).toBe(false);
    expect(s).toContain('KB: warm cozy cafe');
  });

  it('15 quy tắc AIPSO đánh số đủ và phiên bản prompt cố định', () => {
    for (let i = 1; i <= 15; i++) expect(AIPSO_RULES).toContain(`${i}. `);
    expect(UX_PROMPTS).toEqual({ direction: 'ux-direction.v2', page: 'ux-page.v3', fix: 'ux-fix.v4', revise: 'ux-revise.v4', guide: 'ux-guide.v1', critique: 'ux-critique.v1' });
  });

  it('quy tắc 2 và 4 không còn đẩy AI vẽ clip-art hay bịa số trang trí (L-31)', () => {
    expect(AIPSO_RULES).not.toMatch(/có hình riêng: một <svg>/);
    expect(AIPSO_RULES).toMatch(/Lucide/);
    expect(AIPSO_RULES).toMatch(/không bịa/i);
    expect(AIPSO_RULES).toContain('shared.css');
  });

  it('thiếu file skill thì báo rõ file nào, không âm thầm bỏ qua', () => {
    expect(() => uxSystem('page', { ...base, skillsDir: join(dir, 'khong-co') })).toThrow(/taste\/SKILL\.md/);
  });
});
