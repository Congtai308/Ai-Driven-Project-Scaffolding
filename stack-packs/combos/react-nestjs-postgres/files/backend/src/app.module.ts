import { Module } from '@nestjs/common';
import { HealthController } from './health/health.controller';
import { PrismaModule } from './prisma/prisma.module';

// Agent thêm module nghiệp vụ (src/modules/*) vào imports theo docs/ARCHITECTURE.md
@Module({
  imports: [PrismaModule],
  controllers: [HealthController],
})
export class AppModule {}
