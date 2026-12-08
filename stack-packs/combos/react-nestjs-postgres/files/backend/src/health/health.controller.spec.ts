import { ServiceUnavailableException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service';
import { HealthController } from './health.controller';
import { HealthService } from './health.service';

/** SELECT 1 chạy bằng PrismaService giả: resolve = DB trả lời, reject = DB lỗi. */
const withDb = (query: jest.Mock) => new HealthController(new HealthService({ $queryRaw: query } as unknown as PrismaService));

describe('HealthController', () => {
  it('DB trả lời: { status: "ok", db: "ok" }', async () => {
    await expect(withDb(jest.fn().mockResolvedValue([{ '?column?': 1 }])).check()).resolves.toEqual({ status: 'ok', db: 'ok' });
  });

  it('DB lỗi: 503 { status: "error", db: "down" }', async () => {
    const err = await withDb(jest.fn().mockRejectedValue(new Error('ECONNREFUSED'))).check().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ServiceUnavailableException);
    expect((err as ServiceUnavailableException).getResponse()).toEqual({ status: 'error', db: 'down' });
  });
});
