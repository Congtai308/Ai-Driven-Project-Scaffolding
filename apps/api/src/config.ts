import { resolve } from 'node:path';
import { z } from 'zod';

const Env = z.object({
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  API_PORT: z.coerce.number().int().default(4100),
  WEB_ORIGIN: z.string().default('http://localhost:5173'),
  RUNS_DIR: z.string().default('./runs'),
  LLM_PROVIDER: z.enum(['mock', 'claude-code', 'anthropic', 'openai']).default('mock'),
  LLM_MODEL: z.string().optional(),
  /** Đơn giá USD / 1 triệu token theo tiền tố model, vd {"claude-sonnet":{"input":3,"output":15,"cacheRead":0.3,"cacheWrite":3.75}} */
  LLM_PRICES: z.string().default('{}'),
});

export interface Price { input: number; output: number; cacheRead?: number; cacheWrite?: number }

function parsePrices(raw: string): Record<string, Price> {
  try {
    const v = z.record(z.string(), z.object({ input: z.number(), output: z.number(), cacheRead: z.number().optional(), cacheWrite: z.number().optional() })).parse(JSON.parse(raw));
    return v;
  } catch {
    console.error('LLM_PRICES không phải JSON hợp lệ – bỏ qua ước tính chi phí');
    return {};
  }
}

/** Đọc env một chỗ, thiếu thì dừng với thông báo rõ (R-MONO-7). */
export function loadConfig() {
  const parsed = Env.safeParse(process.env);
  if (!parsed.success) {
    console.error(`Cấu hình môi trường không hợp lệ:\n${z.prettifyError(parsed.error)}`);
    process.exit(1);
  }
  const e = parsed.data;
  return {
    ...e,
    RUNS_DIR: resolve(process.cwd(), '..', '..', e.RUNS_DIR),
    MODEL_LABEL: e.LLM_PROVIDER === 'mock' ? 'mock-fixture' : e.LLM_PROVIDER === 'claude-code' ? (e.LLM_MODEL || 'claude-code') : (e.LLM_MODEL ?? ''),
    PRICES: parsePrices(e.LLM_PRICES),
  };
}

export type AppConfig = ReturnType<typeof loadConfig>;
export const CONFIG = Symbol('CONFIG');
export const DB = Symbol('DB');
export const QUEUE = Symbol('QUEUE');
/** Hàng đợi Build Agent (worker xử lý, mỗi lúc 1 build). */
export const BUILD_QUEUE = Symbol('BUILD_QUEUE');
