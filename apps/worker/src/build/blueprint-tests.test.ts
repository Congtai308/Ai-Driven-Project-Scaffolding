import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { blueprintTestCount } from './run-build';

describe('blueprintTestCount', () => {
  const dirs: string[] = [];
  const mk = (content?: string) => {
    const d = mkdtempSync(join(tmpdir(), 'aipso-bp-'));
    dirs.push(d);
    if (content !== undefined) writeFileSync(join(d, 'blueprint.json'), content);
    return d;
  };
  afterEach(() => { for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true }); });

  it('Test Agent tắt (tests rỗng) → 0, bỏ qua nghiệm thu', () => {
    expect(blueprintTestCount(mk('{"tests":[]}'))).toBe(0);
  });
  it('có test → đếm đúng', () => {
    expect(blueprintTestCount(mk('{"tests":[{},{}]}'))).toBe(2);
  });
  it('không đọc được blueprint → coi như có test (vẫn chạy nghiệm thu, không bỏ sót)', () => {
    expect(blueprintTestCount(mk())).toBe(1);
    expect(blueprintTestCount(mk('hỏng'))).toBe(1);
  });
});
