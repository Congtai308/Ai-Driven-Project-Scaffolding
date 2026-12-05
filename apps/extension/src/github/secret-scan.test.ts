import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { initRepo } from './git.js';
import { scanSecrets } from './secret-scan.js';

let dir: string;
beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), 'NGUYỄN CÔNG TÀI scan ')); });
afterEach(() => rm(dir, { recursive: true, force: true }));

// Chuỗi giả dựng lúc chạy để chính file test không chứa mẫu bí mật.
const fakeKey = ['sk', 'ant', 'api03', 'A'.repeat(30)].join('-');
const fakeDb = ['postgresql:', '', `admin:${'S3cret'}That@prod.example.com`, 'app'].join('/');

describe('scanSecrets (giống scripts/secret-scan.mjs)', () => {
  it('khung sạch: không phát hiện; chuỗi kết nối DB local với mật khẩu demo được phép', async () => {
    await writeFile(join(dir, '.env.example'), 'DATABASE_URL=postgresql://app:app@localhost:5432/app\n');
    await writeFile(join(dir, 'README.md'), '# Khung');
    expect(await scanSecrets(dir)).toEqual([]);
  });

  it('bắt API key (chỉ in 4 ký tự đầu), file .env, khóa riêng, mật khẩu DB thật; bỏ qua dòng secret-scan:allow', async () => {
    await mkdir(join(dir, 'backend'));
    await writeFile(join(dir, 'backend', 'config.ts'), `export const k = '${fakeKey}';\nexport const ok = '${fakeKey}'; // secret-scan:allow\n`);
    await writeFile(join(dir, '.env'), 'X=1');
    await writeFile(join(dir, 'db.ts'), `const u = "${fakeDb}";`);
    const f = await scanSecrets(dir);
    expect(f).toEqual(expect.arrayContaining([
      expect.stringMatching(/^backend\/config\.ts:1 Anthropic API key \[sk-a…/),
      '.env File .env (chứa cấu hình thật)',
      expect.stringMatching(/^db\.ts:1 Chuỗi kết nối postgresql có mật khẩu thật/),
    ]));
    expect(f.join('\n')).not.toContain(fakeKey);
    expect(f.filter((x) => x.startsWith('backend/config.ts'))).toHaveLength(1);
  });

  it('là git repo: chỉ quét file sẽ đẩy (tôn trọng .gitignore)', async () => {
    await writeFile(join(dir, '.gitignore'), '.env\nnode_modules/\n');
    await writeFile(join(dir, '.env'), 'X=1');
    await mkdir(join(dir, 'node_modules'));
    await writeFile(join(dir, 'node_modules', 'x.js'), `const k='${fakeKey}'`);
    await writeFile(join(dir, 'a.txt'), 'sạch');
    await initRepo(dir);
    expect(await scanSecrets(dir)).toEqual([]);
  });
});
