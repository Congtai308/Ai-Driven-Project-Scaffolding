import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import {
  Answers,
  Approvals,
  ARTIFACT_PATHS,
  ArchReview,
  ArchitectureDoc,
  artifactOf,
  Confirmed,
  Extracted,
  ProjectFile,
  Proposal,
  QualityReview,
  RunOptions,
  ScaffoldReport,
  STORE_PATHS,
  type Feature,
  type ProjectView,
} from '@aipco/contracts';
import { z } from 'zod';
import { AipsoStore } from '../store/aipso-store.js';

async function art<T>(store: AipsoStore, rel: string, schema: z.ZodType<T>): Promise<{ hash: string; data: T } | null> {
  const a = await store.readJson(rel, artifactOf(schema)).catch(() => null);
  return a ? { hash: a.meta.hash, data: a.data } : null;
}

/** Dữ liệu dự án cho M2, M3 (điểm duyệt) và M4; null khi thư mục không có dự án AIPSO. */
export async function readProjectView(dir: string): Promise<ProjectView | null> {
  const store = new AipsoStore(dir);
  const project = await store.readJson(STORE_PATHS.project, ProjectFile).catch(() => null);
  if (!project) return null;
  const run = await store.readJson(STORE_PATHS.runOptions, RunOptions).catch(() => null);
  const proposal = await art(store, ARTIFACT_PATHS.proposal, Proposal);
  const answers = await store.readJson(STORE_PATHS.answers, Answers).catch(() => null);
  const design = await store.readJson(ARTIFACT_PATHS.design, artifactOf(z.unknown())).catch(() => null);
  const approvals = await store.readJson(ARTIFACT_PATHS.approvals, Approvals).catch(() => null);
  return {
    dir,
    name: project.name,
    runMode: run?.runMode ?? 'auto',
    proposal,
    confirmed: (await art(store, ARTIFACT_PATHS.confirmed, Confirmed))?.data ?? null,
    answers: answers && proposal && answers.proposalHash === proposal.hash ? answers.answers : null,
    review: (await art(store, ARTIFACT_PATHS.review, QualityReview))?.data ?? null,
    architecture: (await art(store, ARTIFACT_PATHS.architecture, ArchitectureDoc))?.data ?? null,
    archReview: (await art(store, ARTIFACT_PATHS.archReview, ArchReview))?.data ?? null,
    designHash: design?.meta.hash ?? null,
    designApproved: !!design && approvals?.design?.hash === design.meta.hash,
    scaffold: (await art(store, ARTIFACT_PATHS.scaffold, ScaffoldReport))?.data ?? null,
    extracted: (await art(store, ARTIFACT_PATHS.extracted, Extracted))?.data ?? null,
  };
}

/**
 * Lưu lựa chọn ở M2 (bộ chức năng, câu trả lời, khóa stack) gắn với bản đề xuất đang xem.
 * Xóa spec/confirmed.json để Agent tổng chốt lại theo lựa chọn mới khi chạy tiếp.
 */
export async function saveM2(dir: string, features: Feature[], answers: Record<string, string>, now: Date): Promise<void> {
  const store = new AipsoStore(dir);
  const proposal = await art(store, ARTIFACT_PATHS.proposal, Proposal);
  if (!proposal) throw new Error('Chưa có đề xuất của Spec Agent để xác nhận.');
  await store.writeJson(STORE_PATHS.features, { features });
  await store.writeJson(STORE_PATHS.answers, Answers.parse({ answers, stackLocked: true, proposalHash: proposal.hash, confirmedAt: now.toISOString() }));
  await rm(join(store.root, ARTIFACT_PATHS.confirmed), { force: true });
}

/** Duyệt thiết kế hiện tại (điểm duyệt FR-42). */
export async function approveDesign(dir: string, now: Date): Promise<void> {
  const store = new AipsoStore(dir);
  const design = await store.readJson(ARTIFACT_PATHS.design, artifactOf(z.unknown())).catch(() => null);
  if (!design) throw new Error('Chưa có thiết kế để duyệt.');
  await store.writeJson(ARTIFACT_PATHS.approvals, { design: { hash: design.meta.hash, approvedAt: now.toISOString() } });
}
