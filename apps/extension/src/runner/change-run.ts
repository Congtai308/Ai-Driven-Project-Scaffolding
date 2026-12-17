import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { copyFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { z } from 'zod';
import type { Blueprint } from '@aipco/blueprint';
import {
  AppliedChange,
  ARTIFACT_PATHS,
  ChangeIntake,
  ChangeList,
  ChangeRequest,
  STORE_PATHS,
  type Acceptance,
  type Answers,
  type ArchitectureDoc,
  type ArchReview,
  type BuildPartResult,
  type ChangeSummary,
  type Confirmed,
  type CriticReview,
  type DomainModel,
  type G3Report,
  type SpecDoc,
  type UiBrief,
  type UiDirections,
  type UiDoc,
} from '@aipco/contracts';
import { applyIntake, changedRequirements, ensureParts, outline, type Affected, type DesignBundle, type IntakePage } from '@aipco/core/team';
import { sha256, stableJson } from '@aipco/core';
import type { AipsoStore } from '../store/aipso-store.js';

/** Artifact của dự án trước CR, chép riêng để chạy tiếp hay làm lại đúng phần chênh (requests/CR-xx/truoc/). */
const PREV = ['spec', 'domain', 'acceptance', 'criticReview', 'archReview', 'architecture', 'design', 'uiDirection', 'ui', 'g3', 'confirmed', 'proposal'] as const;
const prevDir = (id: string) => `requests/${id}/truoc`;
const Art = z.object({ meta: z.unknown(), data: z.unknown() });

/** Chép artifact, kết quả build từng phần và blueprint.json của khung trước CR (chỉ lần đầu; chạy tiếp thì giữ bản đã chép). */
export async function snapshotPrev(store: AipsoStore, id: string, khungDir: string | null): Promise<void> {
  const base = join(store.root, prevDir(id));
  if (existsSync(join(base, 'xong.json'))) return;
  const copy = async (from: string, to: string) => {
    if (!existsSync(from)) return;
    await mkdir(dirname(to), { recursive: true });
    await copyFile(from, to);
  };
  for (const k of PREV) await copy(join(store.root, ARTIFACT_PATHS[k]), join(base, ARTIFACT_PATHS[k]));
  const mods = join(store.root, 'modules');
  if (existsSync(mods)) for (const m of readdirSync(mods)) await copy(join(mods, m, 'module.json'), join(base, 'modules', m, 'module.json'));
  if (khungDir) await copy(join(khungDir, 'blueprint.json'), join(base, 'blueprint.json'));
  await mkdir(base, { recursive: true });
  await store.writeJson(`${prevDir(id)}/xong.json`, { ok: true });
}

export interface PrevState {
  spec: SpecDoc;
  domain: DomainModel;
  acceptance?: Acceptance;
  criticReview?: CriticReview;
  archReview?: ArchReview;
  architecture: ArchitectureDoc;
  design: DesignBundle;
  uiDirection?: UiDirections;
  ui?: UiDoc;
  g3?: G3Report;
  confirmed: Confirmed;
  proposal: unknown;
  blueprint: Blueprint;
  /** Kết quả build theo mã việc (build-foundation, build-module:<m>, build-integration). */
  build: Map<string, BuildPartResult>;
}

/** Đọc bản trước CR đã chép. */
export async function loadPrev(store: AipsoStore, id: string): Promise<PrevState> {
  const read = async (k: (typeof PREV)[number]) => (await store.readJson(`${prevDir(id)}/${ARTIFACT_PATHS[k]}`, Art).catch(() => null))?.data;
  const out: Record<string, unknown> = {};
  for (const k of PREV) {
    const d = await read(k);
    if (d !== undefined) out[k] = d;
  }
  for (const k of ['spec', 'domain', 'architecture', 'design', 'confirmed'] as const) if (!out[k]) throw new Error(`Thiếu bản trước CR của ${k}: dự án chưa xong đủ các bước.`);
  const bpFile = join(store.root, prevDir(id), 'blueprint.json');
  if (!existsSync(bpFile)) throw new Error('Thiếu blueprint.json của khung trước CR.');
  const build = new Map<string, BuildPartResult>();
  const mods = join(store.root, prevDir(id), 'modules');
  if (existsSync(mods)) {
    for (const m of readdirSync(mods)) {
      const r = (await store.readJson(`${prevDir(id)}/modules/${m}/module.json`, Art).catch(() => null))?.data as BuildPartResult | undefined;
      if (r) build.set(m === '_foundation' ? 'build-foundation' : m === '_integration' ? 'build-integration' : `build-module:${m}`, r);
    }
  }
  return { ...(out as Omit<PrevState, 'blueprint' | 'build'>), blueprint: JSON.parse(readFileSync(bpFile, 'utf8')) as Blueprint, build };
}

/** Trang đã có để người dùng chỉ định sửa (route, tên, mã khối của mockup đã duyệt). */
export async function intakePages(store: AipsoStore): Promise<IntakePage[]> {
  const brief = (await store.readJson(ARTIFACT_PATHS.uiBrief, Art).catch(() => null))?.data as UiBrief | undefined;
  const ui = (await store.readJson(ARTIFACT_PATHS.ui, Art).catch(() => null))?.data as UiDoc | undefined;
  if (brief && ui) {
    return brief.pages.map((p) => {
      const page = ui.pages.find((x) => x.id === p.id && x.direction === ui.chosen);
      const file = page ? join(store.root, 'design', 'ui', page.html) : null;
      const parts = file && existsSync(file) ? outline(ensureParts(readFileSync(file, 'utf8'))).map((x) => x.id) : [];
      return { route: p.route || p.id, name: p.name, parts };
    });
  }
  const design = (await store.readJson(ARTIFACT_PATHS.design, Art).catch(() => null))?.data as DesignBundle | undefined;
  return (design?.iface.pages ?? []).filter((p) => p.route !== '*').map((p) => ({ route: p.route, name: p.name, parts: [] }));
}

/** Áp phần hiểu yêu cầu (đã duyệt) vào input/: bộ chức năng, câu trả lời gắn đề xuất, danh sách CR đã áp. */
export async function applyChangeInput(store: AipsoStore, cr: ChangeRequest, intake: ChangeIntake, answers: Answers | null, now: Date): Promise<void> {
  const confirmed = (await store.readJson(ARTIFACT_PATHS.confirmed, Art)).data as Confirmed;
  const proposal = (await store.readJson(ARTIFACT_PATHS.proposal, Art)).data;
  const a = applyIntake({ features: confirmed.features, intake, answers, proposalHash: sha256(stableJson(proposal)), now });
  await store.writeJson(STORE_PATHS.features, a.features);
  await store.writeJson(STORE_PATHS.answers, a.answers);
  const list = (await store.readJson(STORE_PATHS.changes, ChangeList).catch(() => null)) ?? { changes: [] };
  if (!list.changes.some((c) => c.id === cr.id)) await store.writeJson(STORE_PATHS.changes, { changes: [...list.changes, AppliedChange.parse({ id: cr.id, text: cr.text, kind: intake.kind })] });
}

/** CR đã áp vào input/ chưa (chạy tiếp không tiếp nhận lại). */
export async function isApplied(store: AipsoStore, id: string): Promise<boolean> {
  return ((await store.readJson(STORE_PATHS.changes, ChangeList).catch(() => null))?.changes ?? []).some((c) => c.id === id);
}

/** Tóm tắt phần chênh cho màn hình (M3, Story, Tổng quan). */
export function changeSummary(prevSpec: SpecDoc, spec: SpecDoc, intake: ChangeIntake, affected: Affected | null): ChangeSummary {
  const ch = changedRequirements(prevSpec, spec);
  return {
    added: ch.added,
    modified: ch.modified,
    removed: ch.removed,
    modules: affected ? [...affected.modules, ...affected.newModules] : [],
    pages: affected?.pages ?? intake.uiTargets.map((t) => t.page),
    parts: intake.uiTargets.flatMap((t) => t.parts.map((p) => `${t.page}#${p}`)),
    files: [],
    notes: intake.assumptions,
  };
}

/** Ghi trạng thái CR sau một lần chạy. */
export async function finishChange(store: AipsoStore, id: string, status: 'running' | 'paused' | 'done' | 'failed', runId: string, summary?: ChangeSummary): Promise<void> {
  const cr = await store.readJson(STORE_PATHS.request(id), ChangeRequest);
  await store.writeJson(STORE_PATHS.request(id), { ...cr, status, runId, ...(summary ? { summary } : {}) });
}
