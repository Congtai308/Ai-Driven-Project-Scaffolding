import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { icon } from './art.js';

const here = new URL('./', import.meta.url);
const read = (f: string) => readFileSync(new URL(f, here), 'utf8');

describe('lỗi giao diện M4 (S2-145)', () => {
  it('nút chuyển dự án không dùng chung tên class với chấm màu, nên không bị ép 14x14', () => {
    const chip = /<nav class="pswitch"[^]*?<span class="([\w-]+) on"/.exec(read('result-view.ts'))![1]!;
    const bare = read('style.css').split(/\r?\n/).filter((l) => new RegExp(`^\\.${chip}\\b[^{]*\\{`).test(l));
    expect(bare).toEqual([]);
    expect(read('style.css')).toContain(`.result.r3 .${chip} {`);
  });

  it('dải chuyển dự án nằm ngang: đè quy tắc chung của thẻ nav (xếp dọc cho menu thanh bên)', () => {
    expect(read('style.css')).toMatch(/\.result\.r3 \.pswitch \{[^}]*flex-direction: row;/);
  });

  it('mọi icon được gọi đều có hình vẽ', () => {
    const missing = readdirSync(here)
      .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
      .flatMap((f) => [...read(f).matchAll(/\bicon\('([\w-]+)'/g)].filter((m) => icon(m[1]!).includes('aria-hidden="true"></svg>')).map((m) => `${f}: ${m[1]}`));
    expect(missing).toEqual([]);
  });
});
