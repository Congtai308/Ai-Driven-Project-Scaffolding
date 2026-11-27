import { createDb } from '@aipco/db';
import { Inject, Module, type OnModuleDestroy } from '@nestjs/common';
import { Queue } from 'bullmq';
import { BUILD_QUEUE, CONFIG, DB, QUEUE, loadConfig, type AppConfig } from './config';
import { MetricsController } from './metrics/metrics.controller';
import { MetricsService } from './metrics/metrics.service';
import { ProjectsController } from './projects/projects.controller';
import { ProjectsService } from './projects/projects.service';
import { RunsController } from './runs/runs.controller';
import { RunsService } from './runs/runs.service';

const cfg = loadConfig();
const { db, pool } = createDb(cfg.DATABASE_URL);
const redisUrl = new URL(cfg.REDIS_URL);
const connection = { host: redisUrl.hostname, port: Number(redisUrl.port || 6379), password: redisUrl.password || undefined };
const queue = new Queue('aipco', {
  connection,
  defaultJobOptions: { attempts: 2, backoff: { type: 'exponential', delay: 5000 }, removeOnComplete: 500, removeOnFail: 500 },
});
// Build không tự thử lại (tốn tiền, 30–90 phút) – người dùng bấm Build lại / Tiếp tục build
const buildQueue = new Queue('aipco-build', { connection, defaultJobOptions: { attempts: 1, removeOnComplete: 200, removeOnFail: 200 } });

@Module({
  controllers: [ProjectsController, RunsController, MetricsController],
  providers: [
    { provide: CONFIG, useValue: cfg },
    { provide: DB, useValue: db },
    { provide: QUEUE, useValue: queue },
    { provide: BUILD_QUEUE, useValue: buildQueue },
    ProjectsService,
    RunsService,
    MetricsService,
  ],
})
export class AppModule implements OnModuleDestroy {
  constructor(@Inject(QUEUE) private readonly q: Queue, @Inject(CONFIG) readonly config: AppConfig) {}

  async onModuleDestroy() {
    await this.q.close();
    await buildQueue.close();
    await pool.end();
  }
}
