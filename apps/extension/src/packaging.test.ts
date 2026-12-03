import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

describe('đóng gói .vsix', () => {
  it('mọi file esbuild sinh ra (trừ .map) đều được đưa vào .vsix', () => {
    const outs = [...readFileSync(join(root, 'esbuild.mjs'), 'utf8').matchAll(/outfile: '([^']+)'/g)].map((m) => m[1]);
    expect(outs).toContain('dist/runner.cjs');
    const allowed = readFileSync(join(root, '.vscodeignore'), 'utf8').split(/\r?\n/).filter((l) => l.startsWith('!')).map((l) => l.slice(1));
    for (const f of outs) expect(allowed, f).toContain(f);
  });
});
