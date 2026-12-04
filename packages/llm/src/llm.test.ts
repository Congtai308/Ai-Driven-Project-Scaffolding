import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { extractJson, MemoryCache, MockProvider, OutputTruncatedError, structured, TokenMeter, type LlmProvider } from './index';

describe('extractJson', () => {
  it('bỏ code fence', () => {
    expect(extractJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
  });
  it('lấy object ngoài cùng', () => {
    expect(extractJson('Đây: {"a":{"b":2}} xong')).toEqual({ a: { b: 2 } });
  });
  it('JSON trần có chuỗi chứa code fence (```) vẫn đọc đúng', () => {
    const obj = { tests: [{ id: 'T1', note: 'ví dụ:\n```ts\nconst x = { a: 1 };\n```\nxong' }] };
    expect(extractJson(JSON.stringify(obj))).toEqual(obj);
  });
  it('fence bọc ngoài, bên trong chuỗi lại có fence', () => {
    const obj = { a: 'xem ```json\n{"b":1}\n``` nhé', c: [1, { d: '}' }] };
    expect(extractJson(`Kết quả:\n\`\`\`json\n${JSON.stringify(obj, null, 2)}\n\`\`\`\nHết.`)).toEqual(obj);
  });
  it('lời dẫn có dấu ngoặc nhọn sau JSON', () => {
    expect(extractJson('{"a":1}\nGhi chú: dùng {id} cho tham số')).toEqual({ a: 1 });
  });
});

describe('structured', () => {
  const schema = z.object({ n: z.number() });

  it('mock trả dữ liệu theo agent và cache lần sau', async () => {
    const provider = new MockProvider({ demo: { n: 3 } });
    const cache = new MemoryCache();
    const steps: boolean[] = [];
    const deps = { provider, cache, onStep: (s: { cached: boolean }) => { steps.push(s.cached); } };
    const req = { agent: 'demo', promptVersion: 'v1', system: 's', user: 'u', schema };
    expect(await structured(deps, req)).toEqual({ n: 3 });
    expect(await structured(deps, req)).toEqual({ n: 3 });
    expect(steps).toEqual([false, true]);
  });

  it('thử lại khi JSON sai rồi thành công', async () => {
    let calls = 0;
    const provider: LlmProvider = {
      name: 'mock', model: 'x',
      async complete() { calls += 1; return { text: calls === 1 ? '{"n":"sai"}' : '{"n":5}', inputTokens: 10, outputTokens: 5 }; },
    };
    const meter = new TokenMeter();
    expect(await structured({ provider, meter }, { agent: 'a', promptVersion: 'v1', system: 's', user: 'u', schema })).toEqual({ n: 5 });
    expect(calls).toBe(2);
    expect(meter.total).toBe(30);
  });

  it('thành công ở lần thử lại thì lần chạy sau trúng cache ngay (theo yêu cầu gốc)', async () => {
    let calls = 0;
    const provider: LlmProvider = {
      name: 'mock', model: 'x',
      async complete() { calls += 1; return { text: calls === 1 ? '{"n":"sai"}' : '{"n":5}', inputTokens: 10, outputTokens: 5 }; },
    };
    const cache = new MemoryCache();
    const req = { agent: 'a', promptVersion: 'v1', system: 's', user: 'u', schema };
    expect(await structured({ provider, cache }, req)).toEqual({ n: 5 });
    expect(await structured({ provider, cache }, req)).toEqual({ n: 5 });
    expect(calls).toBe(2);
  });

  it('đầu ra bị cắt (max tokens) thì dừng ngay, không gửi lại', async () => {
    let calls = 0;
    const provider: LlmProvider = {
      name: 'mock', model: 'x',
      async complete() { calls += 1; return { text: '{"n":', inputTokens: 10, outputTokens: 5, truncated: true }; },
    };
    const err = await structured({ provider }, { agent: 'a', promptVersion: 'v1', system: 's', user: 'u', schema }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(OutputTruncatedError);
    expect((err as Error).message).toMatch(/bị cắt/);
    expect(calls).toBe(1);
  });

  it('dừng khi vượt ngân sách', async () => {
    const provider = new MockProvider({ a: { n: 1 } });
    await expect(structured({ provider, meter: new TokenMeter(1) }, { agent: 'a', promptVersion: 'v1', system: 'x'.repeat(100), user: 'u', schema })).rejects.toThrow(/ngân sách/);
  });

  it('vượt ngân sách giữa chừng vẫn ghi bước lỗi kèm token đã tiêu và lỗi JSON lần trước', async () => {
    let calls = 0;
    const provider: LlmProvider = {
      name: 'mock', model: 'x',
      async complete() { calls += 1; return { text: '{"n":"sai"}', inputTokens: 100, outputTokens: 50 }; },
    };
    const steps: { status: string; inputTokens: number; outputTokens: number; attempts: number; error?: string }[] = [];
    await expect(structured({ provider, meter: new TokenMeter(200), onStep: (s) => { steps.push(s); } }, { agent: 'a', promptVersion: 'v1', system: 's', user: 'u', schema }))
      .rejects.toThrow(/ngân sách/);
    expect(calls).toBe(2);
    expect(steps).toHaveLength(1);
    expect(steps[0]).toMatchObject({ status: 'error', inputTokens: 200, outputTokens: 100, attempts: 2 });
    expect(steps[0]!.error).toMatch(/ngân sách/);
    expect(steps[0]!.error).toMatch(/expected number/i);
  });
});

describe('cacheKey có ảnh', () => {
  it('ảnh khác thì khóa khác, cùng ảnh thì cùng khóa, không ảnh giữ khóa cũ', async () => {
    const { cacheKey } = await import('./index');
    const base = { provider: 'claude-code', model: 'm', promptVersion: 'v', system: 's', user: 'u' };
    const a = { mediaType: 'image/png' as const, base64: 'AAA' };
    expect(cacheKey({ ...base, images: [a] })).toBe(cacheKey({ ...base, images: [{ ...a }] }));
    expect(cacheKey({ ...base, images: [a] })).not.toBe(cacheKey({ ...base, images: [{ ...a, base64: 'BBB' }] }));
    expect(cacheKey({ ...base, images: [] })).toBe(cacheKey(base));
  });
});
