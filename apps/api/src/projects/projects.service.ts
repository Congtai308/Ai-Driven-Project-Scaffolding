import { findCombo, RequirementAnalysis } from '@aipco/blueprint';
import type { ConfirmProjectBody, CreateProjectBody, StartBuildBody } from '@aipco/contracts';
import { and, asc, desc, eq, projects, runs, type Db } from '@aipco/db';
import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { BUILD_QUEUE, CONFIG, DB, QUEUE, type AppConfig } from '../config';
import { canStartBuild } from './build-guard';
import { projectDto, projectListItem } from '../common/mappers';

@Injectable()
export class ProjectsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(QUEUE) private readonly queue: Queue,
    @Inject(BUILD_QUEUE) private readonly buildQueue: Queue,
    @Inject(CONFIG) private readonly cfg: AppConfig,
  ) {}

  async list() {
    const rows = await this.db.select().from(projects).orderBy(desc(projects.createdAt)).limit(100);
    return rows.map(projectListItem);
  }

  async get(id: string) {
    const [p] = await this.db.select().from(projects).where(eq(projects.id, id));
    if (!p) throw new NotFoundException('Dự án không tồn tại');
    const projectRuns = await this.db.select().from(runs).where(eq(runs.projectId, id)).orderBy(asc(runs.createdAt));
    return projectDto(p, projectRuns);
  }

  /** Tạo dự án + chạy Requirement Agent (bước làm rõ trước khi khóa stack). */
  async create(body: CreateProjectBody) {
    const combo = findCombo(body.frontend, body.backend);
    if (!combo.available) throw new BadRequestException(`Stack ${combo.id} (${combo.label}) chưa có ở Giai đoạn 1 – hiện hỗ trợ S1`);
    const created = await this.db.transaction(async (tx) => {
      const [p] = await tx.insert(projects).values({ name: body.name, input: body, status: 'ANALYZING', stackPackId: combo.packId }).returning();
      const [r] = await tx.insert(runs).values({ projectId: p!.id, kind: 'analyze', status: 'QUEUED', provider: this.cfg.LLM_PROVIDER, model: this.cfg.MODEL_LABEL }).returning();
      return { project: p!, run: r! };
    });
    await this.queue.add('analyze', { projectId: created.project.id, runId: created.run.id }, { jobId: created.run.id });
    return this.get(created.project.id);
  }

  /** Xác nhận câu hỏi làm rõ + KHÓA STACK (R-LOCK-1/2) → sinh gói. */
  async confirm(id: string, body: ConfirmProjectBody) {
    const result = await this.db.transaction(async (tx) => {
      const [p] = await tx.select().from(projects).where(eq(projects.id, id)).for('update');
      if (!p) throw new NotFoundException('Dự án không tồn tại');
      if (p.stackLocked) throw new ConflictException('Stack đã khóa');
      if (p.status !== 'ANALYZED' || !p.analysis) throw new ConflictException('Dự án chưa phân tích xong');
      const analysis = RequirementAnalysis.parse(p.analysis);
      const errors: Record<string, string> = {};
      for (const [qid, answer] of Object.entries(body.answers ?? {})) {
        const q = analysis.clarifications.find((c) => c.id === qid);
        if (!q) errors[qid] = 'Câu hỏi không tồn tại';
        else if (!q.options.includes(answer)) errors[qid] = 'Đáp án không nằm trong lựa chọn';
      }
      if (Object.keys(errors).length) throw new BadRequestException({ message: 'Dữ liệu không hợp lệ', errors });
      const answers = Object.fromEntries(analysis.clarifications.map((c) => [c.id, body.answers?.[c.id] ?? c.default]));
      const updated = await tx.update(projects)
        .set({ stackLocked: true, answers, status: 'GENERATING', version: p.version + 1, updatedAt: new Date() })
        .where(and(eq(projects.id, id), eq(projects.version, p.version)))
        .returning();
      if (!updated.length) throw new ConflictException('Dự án vừa được cập nhật ở nơi khác, hãy tải lại');
      const [r] = await tx.insert(runs).values({ projectId: id, kind: 'generate', status: 'QUEUED', provider: this.cfg.LLM_PROVIDER, model: this.cfg.MODEL_LABEL }).returning();
      return r!;
    });
    await this.queue.add('generate', { projectId: id, runId: result.id }, { jobId: result.id });
    return this.get(id);
  }

  /** Build lại hoặc Tiếp tục build (Build Agent). */
  async startBuild(id: string, body: StartBuildBody) {
    const run = await this.db.transaction(async (tx) => {
      const [p] = await tx.select().from(projects).where(eq(projects.id, id)).for('update');
      if (!p) throw new NotFoundException('Dự án không tồn tại');
      const projectRuns = await tx.select().from(runs).where(eq(runs.projectId, id)).orderBy(asc(runs.createdAt));
      const guard = canStartBuild(projectRuns, body.resume === true);
      if (!guard.ok) throw new ConflictException(guard.message);
      const [r] = await tx.insert(runs).values({ projectId: id, kind: 'build', status: 'QUEUED', provider: 'claude-code', model: 'claude-code' }).returning();
      return { run: r!, resumeDir: guard.resumeDir };
    });
    await this.buildQueue.add('build', { projectId: id, runId: run.run.id, ...(run.resumeDir ? { resumeDir: run.resumeDir } : {}) }, { jobId: run.run.id });
    return this.get(id);
  }

  /** Dừng web đang chạy của dự án (worker giữ tiến trình). */
  async stopApp(id: string) {
    const [p] = await this.db.select({ id: projects.id }).from(projects).where(eq(projects.id, id));
    if (!p) throw new NotFoundException('Dự án không tồn tại');
    await this.queue.add('app-stop', { projectId: id }, { attempts: 1 });
    return { accepted: true };
  }
}
