import { afterEach, describe, expect, it } from 'vitest';
import { setMediaBase } from './art.js';
import { artOf, renderSkillPicker, SKILL_PRESETS, skillIcon, toggleWish } from './skill-art.js';

describe('thẻ skill ở M1', () => {
  it('biểu tượng khớp theo từ khóa, ý lạ dùng mảnh ghép', () => {
    expect(SKILL_PRESETS.map(([n]) => artOf(n))).toEqual(['db', 'shield', 'test', 'palette', 'gauge', 'card', 'mail', 'search']);
    expect(artOf('Tối ưu truy vấn Postgres')).toBe('db');
    expect(artOf('Triển khai Docker')).toBe('box');
    expect(artOf('Đặt lịch hẹn')).toBe('puzzle');
    // Ô màu nhạt + nét màu nhấn, kích thước đúng; ẩn với trình đọc màn hình (tên đã có chữ).
    expect(skillIcon('Bảo mật', 20)).toMatch(/^<span class="sk-ic sk-20" aria-hidden="true"><svg width="20" height="20"/);
  });

  it('thêm, bỏ, không trùng, tối đa 10, bỏ ý quá ngắn', () => {
    expect(toggleWish([], 'Bảo mật')).toEqual(['Bảo mật']);
    expect(toggleWish(['Bảo mật'], 'Bảo mật')).toEqual([]);
    expect(toggleWish(['Bảo mật'], 'Bảo mật', true)).toEqual(['Bảo mật']);
    expect(toggleWish(['a1'], ' x ')).toEqual(['a1']);
    const ten = Array.from({ length: 10 }, (_, i) => `ý ${i}`);
    expect(toggleWish(ten, 'ý mới')).toHaveLength(10);
  });

  it('tìm: lọc thẻ vẽ sẵn không dấu, đang tìm có vòng quay, kết quả có nguồn và lượt cài, đã thêm thì đánh dấu', () => {
    const loading = renderSkillPicker([], '', { query: 'bao mat', loading: true, results: null, error: null });
    expect(loading.match(/class="sk-card/g)).toHaveLength(1);
    expect(loading).toContain('data-skill-add="Bảo mật"');
    expect(loading).toContain('Đang tìm trên skills.sh');
    expect(loading).toContain('value="bao mat"');
    expect(loading).toContain('Thêm “<b>bao mat</b>” làm ý');
    const res = [{ id: 'prisma/skills@prisma-postgres', repo: 'prisma/skills', skill: 'prisma-postgres', installs: 459_700, trusted: true }, { id: 'wshobson/agents@postgresql-table-design', repo: 'wshobson/agents', skill: 'postgresql-table-design', installs: 30_100, trusted: false }];
    const done = renderSkillPicker(['prisma/skills@prisma-postgres'], '', { query: 'postgres', loading: false, results: res, error: null });
    expect(done).toMatch(/data-skill-add="prisma\/skills@prisma-postgres" aria-pressed="true">[\s\S]*?Đã thêm/);
    expect(done).toContain('wshobson/agents · 30K lượt cài');
    expect(done).toContain('Nguồn khác');
    // Thẻ của ý là mã skill: hiện tên skill, nguồn ở dòng phụ.
    expect(done).toMatch(/<span class="sk-tag" title="prisma\/skills@prisma-postgres">[\s\S]*?prisma-postgres <span class="muted small">prisma\/skills<\/span>/);
    expect(renderSkillPicker([], '', { query: 'xyz', loading: false, results: [], error: null })).toContain('skills.sh không có skill hợp stack');
    expect(renderSkillPicker([], '', { query: 'xyz', loading: false, results: null, error: 'Không tìm được trên skills.sh (mất mạng).' })).toContain('mất mạng');
    // Chưa đủ 2 ký tự thì không hiện khối kết quả.
    expect(renderSkillPicker([], '', { query: 'a', loading: false, results: null, error: null })).not.toContain('sk-results');
  });

  it('ô trống có gợi ý cách gõ; có thẻ thì gợi ý ngắn', () => {
    expect(renderSkillPicker([])).toContain('placeholder="Gõ để tìm skill trên skills.sh"');
    expect(renderSkillPicker(['SEO'])).toContain('placeholder="Tìm thêm…"');
  });
});

describe('skill pixel-art (media/skills)', () => {
  afterEach(() => setMediaBase(null));
  it('có data-media: 8 loại có ảnh dùng webp, loại khác vẫn vẽ SVG; thẻ vẽ sẵn dùng cỡ 36', () => {
    setMediaBase('vscode-webview://x/media/');
    expect(skillIcon('Bảo mật', 20)).toContain('<img src="vscode-webview://x/media/skills/shield.webp" alt="" width="20" height="20"');
    expect(skillIcon('Docker')).toContain('<svg');
    expect(renderSkillPicker([])).toContain('skills/db.webp" alt="" width="36"');
  });
  it('không có data-media: vẫn vẽ SVG', () => {
    expect(skillIcon('SEO')).toContain('<svg');
  });
});

describe('icon skill không bung khi thêm thẻ', () => {
  it('style.css đặt kích thước cố định cho cả 3 cỡ icon', async () => {
    const { readFileSync } = await import('node:fs');
    const css = readFileSync(new URL('./style.css', import.meta.url), 'utf8');
    for (const n of [20, 28, 36]) expect(css).toContain(`.sk-ic.sk-${n} { width: ${n}px; height: ${n}px; }`);
  });
});
