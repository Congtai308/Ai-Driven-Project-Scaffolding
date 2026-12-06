import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { HealthService } from './health.service';

/** GET /api/health: backend đang chạy và truy vấn được PostgreSQL (cổng G3 của AIPSO kiểm trường db). */
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Get()
  async check(): Promise<{ status: 'ok'; db: 'ok' }> {
    if (!(await this.health.dbOk())) throw new ServiceUnavailableException({ status: 'error', db: 'down' });
    return { status: 'ok', db: 'ok' };
  }
}
