import type { IncomingMessage, ServerResponse } from 'node:http';

/** Một quy tắc giới hạn tần suất (backend/src/config/app-config.ts): path rỗng = mọi API. */
export interface RateLimitRule {
  path: string;
  max: number;
  windowSec: number;
}

type Req = IncomingMessage & { ip?: string; originalUrl?: string };

/**
 * Giới hạn số yêu cầu mỗi IP trong một khoảng thời gian (yêu cầu phi chức năng, docs/ARCHITECTURE.md mục 6).
 * Đếm trong bộ nhớ của tiến trình; chạy nhiều bản backend thì chuyển sang bộ đếm dùng chung. DO AIPSO SINH.
 */
export function rateLimit(rules: readonly RateLimitRule[]) {
  const hits = new Map<string, { count: number; reset: number }>();
  return (req: Req, res: ServerResponse, next: () => void): void => {
    const path = (req.originalUrl ?? req.url ?? '').split('?')[0];
    const now = Date.now();
    if (hits.size > 10_000) for (const [k, h] of hits) if (h.reset <= now) hits.delete(k);
    for (const [i, r] of rules.entries()) {
      if (r.path && path !== `/api${r.path}`) continue;
      const key = `${i}:${req.ip ?? req.socket.remoteAddress ?? ''}`;
      const h = hits.get(key);
      if (!h || h.reset <= now) {
        hits.set(key, { count: 1, reset: now + r.windowSec * 1000 });
        continue;
      }
      h.count += 1;
      if (h.count > r.max) {
        res.statusCode = 429;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Retry-After', String(Math.ceil((h.reset - now) / 1000)));
        res.end(JSON.stringify({ statusCode: 429, message: 'Bạn thao tác quá nhanh, vui lòng thử lại sau' }));
        return;
      }
    }
    next();
  };
}
