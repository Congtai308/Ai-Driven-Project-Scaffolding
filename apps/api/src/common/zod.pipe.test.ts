import { ConfirmProjectBody, CreateProjectBody } from '@aipco/contracts';
import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { ZodPipe } from './zod.pipe';

describe('ZodPipe', () => {
  it('trả lỗi theo field, tiếng Việt', () => {
    try {
      new ZodPipe(CreateProjectBody).transform({ name: 'x' });
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(BadRequestException);
      const body = (e as BadRequestException).getResponse() as { message: string; errors: Record<string, string> };
      expect(body.message).toBe('Dữ liệu không hợp lệ');
      expect(Object.keys(body.errors)).toEqual(expect.arrayContaining(['name', 'description', 'features']));
    }
  });

  it('bắt buộc xác nhận khóa stack (R-LOCK-1)', () => {
    expect(() => new ZodPipe(ConfirmProjectBody).transform({ answers: {} })).toThrow(BadRequestException);
    expect(new ZodPipe(ConfirmProjectBody).transform({ confirmStackLock: true })).toEqual({ answers: {}, confirmStackLock: true });
  });
});
