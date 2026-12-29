import { mkdirSync, readFileSync, existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { fetchMockupImages } from './images';
import { cleanupTemp, tempDir } from './temp-repo';

afterEach(cleanupTemp);

function khungWith(html: Record<string, string>) {
  const k = tempDir();
  mkdirSync(join(k, 'docs', 'mockups'), { recursive: true });
  for (const [f, h] of Object.entries(html)) writeFileSync(join(k, 'docs', 'mockups', f), h);
  return k;
}

describe('fetchMockupImages (S2-81: ảnh mockup tải về khung, web chạy offline)', () => {
  it('tải mỗi ảnh một lần vào frontend/public/images, ghi README nguồn + giấy phép và bảng đổi đường dẫn', async () => {
    const k = khungWith({
      'trang-chu.html': '<img src="https://picsum.photos/id/954/1600/1000" alt="Cầu"><img src="https://picsum.photos/id/693/600/400">',
      'bai-viet.html': '<div style="background:url(https://picsum.photos/id/954/1600/1000)"></div>',
      'shared.css': '.x{}',
    });
    const asked: string[] = [];
    const r = await fetchMockupImages(k, async (url) => { asked.push(url); return Buffer.from('JPG'); });
    expect(asked.sort()).toEqual(['https://picsum.photos/id/693/600/400', 'https://picsum.photos/id/954/1600/1000']);
    expect(r).toEqual({ saved: ['/images/p693-600x400.jpg', '/images/p954-1600x1000.jpg'], downloaded: 2, failed: 0 });
    expect(readFileSync(join(k, 'frontend/public/images/p954-1600x1000.jpg'), 'utf8')).toBe('JPG');
    const readme = readFileSync(join(k, 'frontend/public/images/README.md'), 'utf8');
    expect(readme).toContain('| https://picsum.photos/id/954/1600/1000 | /images/p954-1600x1000.jpg |');
    expect(readme).toMatch(/Unsplash/);
    // Chạy lại: ảnh đã có thì không tải lại.
    asked.length = 0;
    const again = await fetchMockupImages(k, async (url) => { asked.push(url); return Buffer.from('JPG'); });
    expect(asked).toEqual([]);
    expect(again.downloaded).toBe(0);
  });

  it('ảnh Unsplash trong mockup cũng được tải (trước đây bỏ qua, web hiện hình vẽ thay thế)', async () => {
    const url = 'https://images.unsplash.com/photo-1629909613654-28e377c37b09?w=1200&amp;h=1200&amp;fit=crop';
    const k = khungWith({ 'a.html': `<img src="${url}"><div style="background:url('https://images.unsplash.com/photo-12-ab?w=600')"></div>` });
    const asked: string[] = [];
    const r = await fetchMockupImages(k, async (u) => { asked.push(u); return Buffer.from('J'); });
    expect(asked).toContain('https://images.unsplash.com/photo-1629909613654-28e377c37b09?w=1200&h=1200&fit=crop');
    expect(r.saved).toEqual(['/images/u12-ab-600.jpg', '/images/u1629909613654-28e377c37b09-1200x1200.jpg']);
  });

  it('ảnh tìm theo từ khóa (StockSnap, rawpixel) cũng được tải', async () => {
    const k = khungWith({ 'a.html': '<img src="https://cdn.stocksnap.io/img-thumbs/960w/AB12.jpg"><img src="https://images.rawpixel.com/editor_1024/cHJp+d=.jpg"><img src="https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/D%28x%29.jpg/1280px-D%28x%29.jpg">' });
    const r = await fetchMockupImages(k, async () => Buffer.from('J'));
    expect(r.downloaded).toBe(3);
    expect(r.saved.every((p) => /^\/images\/s-[0-9a-f]{12}\.jpg$/.test(p))).toBe(true);
  });

  it('mất mạng hoặc ảnh lỗi: bỏ qua ảnh đó (trang dùng link gốc), không làm hỏng build; không có mockup thì không làm gì', async () => {
    const k = khungWith({ 'a.html': '<img src="https://picsum.photos/id/1/600/400"><img src="https://picsum.photos/id/2/600/400">' });
    const r = await fetchMockupImages(k, async (url) => (url.includes('/id/1/') ? null : Buffer.from('JPG')));
    expect(r).toEqual({ saved: ['/images/p2-600x400.jpg'], downloaded: 1, failed: 1 });
    expect(readFileSync(join(k, 'frontend/public/images/README.md'), 'utf8')).toMatch(/Chưa tải được 1 ảnh/);
    const empty = tempDir();
    expect(await fetchMockupImages(empty, async () => Buffer.from('x'))).toEqual({ saved: [], downloaded: 0, failed: 0 });
    expect(existsSync(join(empty, 'frontend/public/images'))).toBe(false);
  });

  it('chỉ nhận URL picsum dạng id/rộng/cao (không tải link lạ trong mockup); tối đa 80 ảnh', async () => {
    const many = Array.from({ length: 90 }, (_, i) => `<img src="https://picsum.photos/id/${i + 10}/600/400">`).join('');
    const k = khungWith({ 'a.html': `<img src="https://evil.example/x.jpg"><img src="https://picsum.photos/id/5/600/400?grayscale">${many}` });
    const asked: string[] = [];
    await fetchMockupImages(k, async (url) => { asked.push(url); return Buffer.from('J'); });
    expect(asked.some((u) => u.includes('evil'))).toBe(false);
    expect(asked).toHaveLength(80);
  });
});
