import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { ZipFile } from 'yazl';

const FIXED_MTIME = new Date('2026-01-01T00:00:00Z');

function mode(path: string): number {
  return /\.(mjs|sh)$/.test(path) || path.endsWith('mvnw') ? 0o100755 : 0o100644;
}

/** Ghi gói ra thư mục (thứ tự tất định). */
export function writeFiles(outDir: string, files: Map<string, string>): void {
  for (const path of [...files.keys()].sort()) {
    const target = join(outDir, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, files.get(path)!, { encoding: 'utf8', mode: mode(path) & 0o777 });
  }
}

/** Đóng ZIP tất định: thứ tự cố định, mtime cố định, tên UTF-8 (R-GEN-1, R-GEN-3). */
export function zipFiles(files: Map<string, string>, rootName: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const zip = new ZipFile();
    for (const path of [...files.keys()].sort()) {
      zip.addBuffer(Buffer.from(files.get(path)!, 'utf8'), `${rootName}/${path}`, { mtime: FIXED_MTIME, mode: mode(path) });
    }
    zip.end();
    const chunks: Buffer[] = [];
    zip.outputStream.on('data', (c: Buffer) => chunks.push(c));
    zip.outputStream.on('end', () => resolve(Buffer.concat(chunks)));
    zip.outputStream.on('error', reject);
  });
}
