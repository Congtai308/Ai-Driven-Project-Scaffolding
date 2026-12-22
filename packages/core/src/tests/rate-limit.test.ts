import { afterEach, describe, expect, it } from 'vitest';

type Handler = (req: object, res: object, next: () => void) => void;
/** Middleware thật của khung (stack pack), nạp qua đường dẫn động vì nằm ngoài package. */
async function limiter(): Promise<Handler> {
  const path = new URL('../../../../stack-packs/combos/react-nestjs-postgres/files/backend/src/common/rate-limit.middleware.ts', import.meta.url).href;
  const m = (await import(/* @vite-ignore */ path)) as { rateLimit: (r: object[]) => Handler };
  return m.rateLimit([{ path: '/auth/login', max: 2, windowSec: 60 }]);
}
const hit = (h: Handler, test?: string) => {
  let passed = false;
  h({ originalUrl: '/api/auth/login', ip: '1.1.1.1', headers: test ? { 'x-aipso-test': test } : {}, socket: {} }, { setHeader: () => undefined, end: () => undefined }, () => (passed = true));
  return passed;
};

describe('giới hạn tần suất của khung khi chạy test nghiệm thu (L-44)', () => {
  const env = { ...process.env };
  afterEach(() => { process.env = { ...env }; });

  it('nghiệm thu: mỗi test một bộ đếm, trong một test vẫn chặn đúng mức', async () => {
    process.env.AIPSO_ACCEPTANCE = '1';
    process.env.NODE_ENV = 'development';
    const h = await limiter();
    expect([hit(h, 'a'), hit(h, 'a'), hit(h, 'a')]).toEqual([true, true, false]);
    expect(hit(h, 'b')).toBe(true);
  });

  it('chạy thường hoặc production: header test không lách được giới hạn', async () => {
    for (const [flag, node] of [[undefined, 'development'], ['1', 'production']] as const) {
      if (flag) process.env.AIPSO_ACCEPTANCE = flag;
      else delete process.env.AIPSO_ACCEPTANCE;
      process.env.NODE_ENV = node;
      const h = await limiter();
      expect([hit(h, 'a'), hit(h, 'b'), hit(h, 'c')]).toEqual([true, true, false]);
    }
  });
});
