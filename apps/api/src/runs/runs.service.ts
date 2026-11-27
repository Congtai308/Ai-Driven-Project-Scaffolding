import { agentSteps, asc, eq, gt, and, runEvents, runs, type Db } from '@aipco/db';
import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { canCancel } from '../projects/build-guard';
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { DB } from '../config';
import { runDto } from '../common/mappers';

const TERMINAL = new Set(['DONE', 'FAILED', 'BUDGET_EXCEEDED', 'CANCELLED']);

@Injectable()
export class RunsService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async row(id: string) {
    const [r] = await this.db.select().from(runs).where(eq(runs.id, id));
    if (!r) throw new NotFoundException('Lượt chạy không tồn tại');
    return r;
  }

  async get(id: string) {
    return runDto(await this.row(id));
  }

  /** Hủy build: QUEUED → CANCELLED ngay; RUNNING → CANCELLING (worker kill cây tiến trình, lưu commit wip). */
  async cancel(id: string) {
    const r = await this.row(id);
    if (!canCancel(r)) throw new ConflictException('Không thể hủy');
    const next = r.status === 'QUEUED' ? 'CANCELLED' : 'CANCELLING';
    const updated = await this.db.update(runs).set({ status: next, ...(next === 'CANCELLED' ? { finishedAt: new Date() } : {}) })
      .where(and(eq(runs.id, id), eq(runs.status, r.status))).returning();
    if (!updated.length) throw new ConflictException('Lượt build vừa đổi trạng thái, hãy tải lại');
    await this.db.insert(runEvents).values({ runId: id, type: 'status', data: { status: next } });
    return runDto(updated[0]!);
  }

  isTerminal(status: string) {
    return TERMINAL.has(status);
  }

  async eventsAfter(runId: string, afterId: number) {
    return this.db.select().from(runEvents).where(and(eq(runEvents.runId, runId), gt(runEvents.id, afterId))).orderBy(asc(runEvents.id)).limit(200);
  }

  async steps(runId: string) {
    await this.row(runId);
    const rows = await this.db.select().from(agentSteps).where(eq(agentSteps.runId, runId)).orderBy(asc(agentSteps.id));
    return rows.map((s) => ({ agent: s.agent, model: s.model, promptVersion: s.promptVersion, inputTokens: s.inputTokens, outputTokens: s.outputTokens, durationMs: s.durationMs, cached: s.cached, attempts: s.attempts, status: s.status }));
  }

  private async outDir(id: string) {
    const r = await this.row(id);
    if (r.status !== 'DONE' || !r.outDir || !existsSync(r.outDir)) throw new NotFoundException('Gói chưa sẵn sàng');
    return { run: r, dir: r.outDir };
  }

  async files(id: string) {
    const { dir } = await this.outDir(id);
    const out: Array<{ path: string; size: number }> = [];
    const walk = (d: string) => {
      for (const name of readdirSync(d).sort()) {
        const p = join(d, name);
        const st = statSync(p);
        if (st.isDirectory()) walk(p);
        else out.push({ path: relative(dir, p).split(sep).join('/'), size: st.size });
      }
    };
    walk(dir);
    return out;
  }

  /** Đọc 1 file trong gói – chặn path traversal. */
  async file(id: string, path: string) {
    if (!path) throw new BadRequestException('Thiếu path');
    const { dir } = await this.outDir(id);
    const target = resolve(dir, path);
    if (!target.startsWith(resolve(dir) + sep)) throw new BadRequestException('Đường dẫn không hợp lệ');
    if (!existsSync(target) || !statSync(target).isFile()) throw new NotFoundException('File không tồn tại');
    if (statSync(target).size > 1_000_000) throw new BadRequestException('File quá lớn để xem');
    return { path, content: readFileSync(target, 'utf8') };
  }

  async zip(id: string) {
    const { run } = await this.outDir(id);
    if (!run.zipPath || !existsSync(run.zipPath)) throw new NotFoundException('Gói chưa sẵn sàng');
    return run.zipPath;
  }
}
