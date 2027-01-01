import type { NextFunction, Request, Response } from 'express';

/** Header bảo mật cơ bản cho API: không đoán kiểu nội dung, không cho trang khác nhúng, không lộ đường dẫn khi chuyển trang. */
export function securityHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
}
