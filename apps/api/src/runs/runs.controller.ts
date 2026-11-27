import { Controller, Get, Header, Headers, HttpCode, Param, ParseUUIDPipe, Post, Query, Res, Sse, StreamableFile, type MessageEvent } from '@nestjs/common';
import type { Response } from 'express';
import { createReadStream } from 'node:fs';
import { basename } from 'node:path';
import { Observable } from 'rxjs';
import { RunsService } from './runs.service';

const uuid = new ParseUUIDPipe({ errorHttpStatusCode: 404 });

@Controller('runs')
export class RunsController {
  constructor(private readonly runs: RunsService) {}

  @Get(':id')
  get(@Param('id', uuid) id: string) {
    return this.runs.get(id);
  }

  @Post(':id/cancel')
  @HttpCode(202)
  cancel(@Param('id', uuid) id: string) {
    return this.runs.cancel(id);
  }

  @Get(':id/steps')
  steps(@Param('id', uuid) id: string) {
    return this.runs.steps(id);
  }

  /** SSE tiến độ: heartbeat 15s, nối lại bằng Last-Event-ID, sự kiện lưu DB (R-API-2). */
  @Sse(':id/events')
  @Header('X-Accel-Buffering', 'no')
  @Header('Cache-Control', 'no-cache, no-transform')
  events(@Param('id', uuid) id: string, @Headers('last-event-id') lastEventId?: string, @Query('after') after?: string): Observable<MessageEvent> {
    let cursor = Number(lastEventId ?? after ?? 0) || 0;
    return new Observable<MessageEvent>((sub) => {
      let stopped = false;
      let sinceBeat = 0;
      const tick = async () => {
        if (stopped) return;
        try {
          const evs = await this.runs.eventsAfter(id, cursor);
          for (const e of evs) {
            cursor = e.id;
            sub.next({ id: String(e.id), type: 'progress', data: { id: e.id, type: e.type, data: e.data, createdAt: e.createdAt.toISOString() } });
          }
          const run = await this.runs.row(id);
          if (this.runs.isTerminal(run.status) && evs.length === 0) {
            sub.next({ type: 'end', data: { status: run.status } });
            sub.complete();
            return;
          }
          sinceBeat += 1;
          if (sinceBeat >= 15) { sinceBeat = 0; sub.next({ type: 'ping', data: {} }); }
        } catch (err) {
          sub.error(err);
          return;
        }
        setTimeout(() => { void tick(); }, 1000);
      };
      void tick();
      return () => { stopped = true; };
    });
  }

  @Get(':id/files')
  files(@Param('id', uuid) id: string) {
    return this.runs.files(id);
  }

  @Get(':id/file')
  file(@Param('id', uuid) id: string, @Query('path') path: string) {
    return this.runs.file(id, path);
  }

  @Get(':id/download')
  async download(@Param('id', uuid) id: string, @Res({ passthrough: true }) res: Response) {
    const path = await this.runs.zip(id);
    res.set({ 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="${basename(path)}"` });
    return new StreamableFile(createReadStream(path));
  }
}
