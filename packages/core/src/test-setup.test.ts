import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('vitest.setup.ts (S2-93)', () => {
  it('AIPSO_TEST_TMP đặt thì mọi test tạo thư mục tạm ở đó (tmpdir()); không đặt thì giữ mặc định của máy', () => {
    const want = process.env.AIPSO_TEST_TMP;
    if (want) expect(resolve(tmpdir())).toBe(resolve(want));
    else expect(tmpdir()).toBeTruthy();
  });
});
