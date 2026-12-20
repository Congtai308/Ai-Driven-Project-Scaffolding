#!/usr/bin/env node
// prisma generate chỉ khi cần. Do AIPSO sinh – không sửa.
// lint → typecheck → build → test đều cần Prisma Client; trước đây mỗi lệnh gọi lại prisma generate (vài giây mỗi lần).
// Giờ: schema.prisma, prisma.config.ts và phiên bản Prisma không đổi, client đã có thì bỏ qua.
// Chạy trong thư mục backend (npm run ... -w backend). Ép chạy lại: xóa backend/.cache/prisma.hash.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const cwd = process.cwd();
const require = createRequire(join(cwd, 'package.json'));
const cli = require.resolve('prisma/build/index.js');
const version = JSON.parse(readFileSync(require.resolve('prisma/package.json'), 'utf8')).version;
const read = (p) => (existsSync(join(cwd, p)) ? readFileSync(join(cwd, p), 'utf8') : '');
const hash = createHash('sha256').update([version, read('prisma/schema.prisma'), read('prisma.config.ts')].join('\0')).digest('hex');
const mark = join(cwd, '.cache', 'prisma.hash');

if (existsSync(join(cwd, 'src', 'generated', 'prisma')) && read('.cache/prisma.hash') === hash) {
  console.log('Prisma Client đã khớp schema: bỏ qua prisma generate');
  process.exit(0);
}
const r = spawnSync(process.execPath, [cli, 'generate'], { cwd, stdio: 'inherit' });
if (r.status !== 0) process.exit(r.status ?? 1);
mkdirSync(join(cwd, '.cache'), { recursive: true });
writeFileSync(mark, hash);
