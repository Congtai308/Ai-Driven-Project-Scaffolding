import { BadRequestException, type PipeTransform } from '@nestjs/common';
import { z } from 'zod';

/** Validate body bằng chính schema trong @aipco/contracts (R-API-1). */
export class ZodPipe<T extends z.ZodType> implements PipeTransform {
  constructor(private readonly schema: T) {}

  transform(value: unknown): z.infer<T> {
    const parsed = this.schema.safeParse(value);
    if (parsed.success) return parsed.data;
    const errors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join('.') || '_';
      if (!errors[key]) errors[key] = issue.message;
    }
    throw new BadRequestException({ message: 'Dữ liệu không hợp lệ', errors });
  }
}
