import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { srsPrompt } from './srs-prompt';

describe('prompt viết SRS ở Bộ tri thức (S2-128)', () => {
  it('lấy đúng khối để dán, đủ phần người dùng điền', () => {
    const doc = readFileSync(join(fileURLToPath(import.meta.url), '../../../../../docs/PROMPT-VIET-SRS.md'), 'utf8');
    const p = srsPrompt(doc);
    expect(p).toContain('# Ý TƯỞNG');
    expect(p).not.toContain('Cách dùng:');
    expect(p).not.toContain('````');
  });

  it('gói .vsix có kèm file prompt', () => {
    expect(readFileSync(join(fileURLToPath(import.meta.url), '../../../.vscodeignore'), 'utf8')).toContain('!dist/PROMPT-VIET-SRS.md');
  });
});
