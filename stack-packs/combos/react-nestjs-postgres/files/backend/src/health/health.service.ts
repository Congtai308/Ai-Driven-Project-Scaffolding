import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/** Kiểm PostgreSQL trả lời được (SELECT 1). Controller không gọi Prisma trực tiếp (rules/backend.md). */
@Injectable()
export class HealthService {
  constructor(private readonly prisma: PrismaService) {}

  async dbOk(): Promise<boolean> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return true;
    } catch {
      return false;
    }
  }
}
