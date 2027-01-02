import { BadRequestException } from '@nestjs/common';

/** Loại file → đuôi được nhận. Cần loại khác thì khai thêm đúng loại đó, không nhận mọi file. */
export const IMAGE_TYPES: Record<string, readonly string[]> = { 'image/jpeg': ['.jpg', '.jpeg'], 'image/png': ['.png'], 'image/webp': ['.webp'] };

type Done = (error: Error | null, accept: boolean) => void;

/** Tùy chọn cho FileInterceptor: một file, đúng loại và đuôi, không quá `maxMb` MB. DO AIPSO SINH. */
export function uploadLimits(types: Record<string, readonly string[]>, maxMb: number) {
  return {
    limits: { fileSize: maxMb * 1024 * 1024, files: 1 },
    fileFilter: (_req: unknown, file: { mimetype: string; originalname: string }, done: Done): void => {
      const ok = types[file.mimetype]?.some((ext) => file.originalname.toLowerCase().endsWith(ext)) ?? false;
      done(ok ? null : new BadRequestException('Loại file không được hỗ trợ'), ok);
    },
  };
}
