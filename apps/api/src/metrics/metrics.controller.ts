import { BuildReportBody } from '@aipco/contracts';
import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ZodPipe } from '../common/zod.pipe';
import { MetricsService } from './metrics.service';

const uuid = new ParseUUIDPipe({ errorHttpStatusCode: 404 });

@Controller()
export class MetricsController {
  constructor(private readonly metrics: MetricsService) {}

  @Get('metrics/summary')
  summary() {
    return this.metrics.summary();
  }

  /** Nhận báo cáo build từ `npm run aipco:report -- --upload` hoặc upload file trên giao diện. */
  @Post('projects/:id/build-reports')
  @HttpCode(201)
  add(@Param('id', uuid) id: string, @Body(new ZodPipe(BuildReportBody)) body: BuildReportBody) {
    return this.metrics.addBuildReport(id, body);
  }

  @Get('projects/:id/build-reports')
  list(@Param('id', uuid) id: string) {
    return this.metrics.buildReportsOf(id);
  }
}
