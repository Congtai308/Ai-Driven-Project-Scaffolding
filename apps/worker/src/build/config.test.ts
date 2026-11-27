import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BuildEnv } from './config';

describe('BuildEnv', () => {
  it('biến để trống (như .env.example) → dùng mặc định / không đặt', () => {
    const e = BuildEnv.parse({ BUILD_BUDGET_USD: '', BUILD_TIMEOUT_MIN: '', BUILD_MODEL: '', BUILD_AGENT_CMD: '', BUILD_ENABLED: '' });
    expect(e.BUILD_BUDGET_USD).toBeUndefined();
    expect(e.BUILD_TIMEOUT_MIN).toBe(120);
    expect(e.BUILD_MODEL).toBeUndefined();
    expect(e.BUILD_AGENT_CMD).toBeUndefined();
    expect(e.BUILD_ENABLED).toBe(true);
  });

  it('đọc được nguyên các dòng BUILD_* trong .env.example', () => {
    const lines = readFileSync(join(__dirname, '..', '..', '..', '..', '.env.example'), 'utf8').split(/\r?\n/);
    const vars = Object.fromEntries(lines.filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
    expect(() => BuildEnv.parse(vars)).not.toThrow();
  });

  it('BUILD_BUDGET_USD=0 hoặc âm vẫn bị từ chối', () => {
    expect(() => BuildEnv.parse({ BUILD_BUDGET_USD: '-1' })).toThrow();
  });
});
