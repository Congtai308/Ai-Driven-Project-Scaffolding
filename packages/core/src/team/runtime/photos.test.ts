import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { fillPhotos, firstFound, parseCommons, parseResults, retried } from './photos';
import { cleanupTemp, tempDir } from './temp-repo';

afterEach(cleanupTemp);

const A = 'https://cdn.stocksnap.io/img-thumbs/960w/AAA.jpg';
const B = 'https://images.rawpixel.com/editor_1024/cHJpdmF0ZS9.jpg';

describe('fillPhotos (S2-125: ảnh mockup theo từ khóa)', () => {
  it('đổi chỗ giữ ảnh thành ảnh thật, số thứ tự lấy ảnh khác nhau, mỗi từ khóa chỉ tìm một lần và nhớ lại', async () => {
    const dir = tempDir();
    const asked: string[] = [];
    const search = async (q: string) => { asked.push(q); return [A, B]; };
    const html = '<img src="https://photo.aipso/dental-clinic/1200x800"><img src="https://photo.aipso/dental-clinic/600x400/2"><img src="https://photo.aipso/dental-clinic/600x400/3">';
    const out = await fillPhotos(html, { cacheDir: dir, search });
    expect(out).toBe(`<img src="${A}"><img src="${B}"><img src="${A}">`);
    expect(asked).toEqual(['dental clinic']);
    await fillPhotos(html, { cacheDir: dir, search });
    expect(asked).toHaveLength(1);
    expect(JSON.parse(readFileSync(join(dir, 'photos.json'), 'utf8'))).toEqual({ 'dental clinic': [A, B] });
  });

  it('không ra kết quả thì thử từ cuối; mất mạng thì nền màu, không để ảnh vỡ và không nhớ kết quả lỗi', async () => {
    const dir = tempDir();
    const asked: string[] = [];
    const one = await fillPhotos('url(https://photo.aipso/cozy-dentist/800x600)', { cacheDir: dir, search: async (q) => { asked.push(q); return q === 'dentist' ? [A] : []; } });
    expect(one).toBe(`url(${A})`);
    expect(asked).toEqual(['cozy dentist', 'dentist']);
    const off = await fillPhotos('<img src="https://photo.aipso/spa/400x300">', { cacheDir: tempDir(), search: async () => { throw new Error('mất mạng'); } });
    expect(off).toMatch(/^<img src="data:image\/svg\+xml,[^"'() ]+">$/);
    expect(await fillPhotos('<p>không có ảnh</p>', { cacheDir: dir, search: async () => { throw new Error('không được gọi'); } })).toBe('<p>không có ảnh</p>');
  });

  it('nguồn đầu hết lượt hoặc không ra thì sang nguồn sau', async () => {
    const limited = async () => { throw new Error('429'); };
    await expect(firstFound(limited, async () => [A])('x')).resolves.toEqual([A]);
    await expect(firstFound(async () => [], async () => [B])('x')).resolves.toEqual([B]);
    await expect(firstFound(limited, limited)('x')).rejects.toThrow('429');
  });

  it('Commons báo đang bận (mã 200 kèm error) là lỗi, được thử lại', async () => {
    expect(() => parseCommons({ error: { info: 'Search is currently too busy.' } })).toThrow('too busy');
    let n = 0;
    await expect(retried(async () => { if (++n < 3) throw new Error('busy'); return [A]; }, [0, 0])('x')).resolves.toEqual([A]);
    await expect(retried(async () => { throw new Error('busy'); }, [0])('x')).rejects.toThrow('busy');
  });

  it('Wikimedia Commons: chỉ ảnh JPEG của Commons theo đúng thứ tự tìm, ảnh ngang trước, bỏ tranh, bỏ đuôi theo dõi', () => {
    const p = (index: number, title: string, thumburl: string, width = 3000, height = 2000, mime = 'image/jpeg') => ({ index, title, imageinfo: [{ thumburl, width, height, mime }] });
    const C = 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/Dentist%28x%29.jpg/1280px-Dentist%28x%29.jpg';
    const D = 'https://upload.wikimedia.org/wikipedia/commons/9/9e/Tall.jpg';
    expect(parseCommons({ query: { pages: {
      3: p(3, 'File:Tall.jpg', D, 1000, 1500), 1: p(1, 'File:Dentist(x).jpg', `${C}?utm_source=commons`), 2: p(2, 'File:The Dentist MET.jpg', D),
      4: p(4, 'File:x.png', 'https://upload.wikimedia.org/wikipedia/commons/x.png', 3000, 2000, 'image/png'),
    } } })).toEqual([C, D]);
    expect(parseCommons({})).toEqual([]);
  });

  it('chỉ nhận ảnh chụp của hai kho đã chọn, bỏ tranh vẽ, ảnh tư liệu cũ và ảnh trùng', () => {
    const r = (url: string, title: string, width = 3000, height = 2000) => ({ url, title, width, height });
    expect(parseResults({ results: [
      r('https://images.rawpixel.com/image_png_1300/x.png', 'Dentist png illustration'),
      r('https://images.rawpixel.com/editor_1024/old.jpg', 'Vintage 60s dental clinic'),
      r('https://images.rawpixel.com/editor_1024/tall.jpg', 'Dentist', 2000, 3000),
      r(A, 'Chair Dentist'), r('https://cdn.stocksnap.io/img-thumbs/960w/SAME.jpg', 'Chair Dentist'),
      r('https://evil.example/x.jpg', 'Dentist'),
    ] })).toEqual([A, 'https://images.rawpixel.com/editor_1024/tall.jpg']);
    expect(parseResults({})).toEqual([]);
  });
});
