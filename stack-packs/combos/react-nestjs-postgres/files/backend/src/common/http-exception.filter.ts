import { ArgumentsHost, Catch, ExceptionFilter, HttpException } from '@nestjs/common';

interface JsonResponse { status(code: number): { json(body: unknown): void } }

/** Mọi lỗi trả đúng định dạng docs/API.md: { statusCode, message, errors? } */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<JsonResponse>();
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      const raw = typeof body === 'string' ? body : (body as { message?: unknown }).message;
      const message = Array.isArray(raw) ? String(raw[0]) : String(raw ?? exception.message);
      const errors = typeof body === 'object' ? (body as { errors?: Record<string, string> }).errors : undefined;
      res.status(status).json({ statusCode: status, message, ...(errors ? { errors } : {}) });
      return;
    }
    console.error(exception);
    res.status(500).json({ statusCode: 500, message: 'Lỗi máy chủ' });
  }
}
