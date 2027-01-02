import { ProjectView as ProjectViewSchema } from '@aipco/contracts';
import { stat, readdir, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { pickColors, recolorUi } from '@aipco/core/team';
import {
  SRS_STYLE,
  type SrsColors,
  Answers,
  Approvals,
  ARTIFACT_PATHS,
  ArchReview,
  ArchitectureDoc,
  artifactOf,
  businessTermsOf,
  BuildPartResult,
  buildPartPath,
  BuildRequest,
  changeTicketDetail,
  DomainModel,
  Ticket,
  UiDirections,
  UiDoc,
  Confirmed,
  Extracted,
  G3Report,
  ProjectFile,
  ChangeIntake,
  Proposal,
  FollowUps,
  Coverage,
  SkillCandidates,
  QualityReview,
  CriticReview,
  RunOptions,
  ScaffoldReport,
  STORE_PATHS,
  type Feature,
  type ProjectView,
  Advice,
} from '@aipco/contracts';
import { projectCost, realFails, ticketsFromReview } from '@aipco/core/team';
import { z } from 'zod';
import { readCalls } from '../usage/usage.js';
import { AipsoStore } from '../store/aipso-store.js';
import { seoCheck } from './seo-check';
import { intakeApproved, listChanges } from './changes.js';
import { khungFiles } from './files.js';
import { reqsView } from './reqs.js';
import { deployView } from './deploy-action.js';

async function followupsOf(store: AipsoStore): Promise<FollowUps | null> {
  const r2 = (await art(store, ARTIFACT_PATHS.followups, FollowUps))?.data;
  const r3 = (await art(store, ARTIFACT_PATHS.followups3, FollowUps))?.data;
  return r2 || r3 ? { questions: [...(r2?.questions ?? []), ...(r3?.questions ?? [])] } : null;
}

export async function art<T>(store: AipsoStore, rel: string, schema: z.ZodType<T>): Promise<{ hash: string; data: T } | null> {
  const a = await store.readJson(rel, artifactOf(schema)).catch(() => null);
  return a ? { hash: a.meta.hash, data: a.data } : null;
}

/** Build Agent trên M4: yêu cầu build, kết quả từng phần (nền tảng trước, tích hợp sau cùng), số worker của M1. */
async function buildView(store: AipsoStore, workers: number): Promise<NonNullable<ProjectView['build']>> {
  const names = await readdir(join(store.root, 'modules'), { withFileTypes: true }).then((es) => es.filter((e) => e.isDirectory()).map((e) => e.name)).catch(() => []);
  const parts: BuildPartResult[] = [];
  for (const n of names) {
    const r = await art(store, buildPartPath(n), BuildPartResult);
    if (r) parts.push(r.data);
  }
  const rank = (p: string) => (p === '_foundation' ? 0 : p === '_integration' ? 2 : 1);
  parts.sort((a, b) => rank(a.part) - rank(b.part) || (a.tasks[0] ?? '').localeCompare(b.tasks[0] ?? ''));
  return { request: await store.readJson(STORE_PATHS.buildRequest, BuildRequest).catch(() => null), parts, workers };
}

/** Token cả dự án theo Agent: lời gọi AI của mọi lần chạy + Build (token mới; đọc cache rẻ khoảng 1/10 nên không cộng). */
export async function projectUsage(dir: string, parts: BuildPartResult[]): Promise<NonNullable<ProjectView['usage']>> {
  const by = new Map<string, { agent: string; tokensIn: number; tokensOut: number; calls: number }>();
  const add = (agent: string, tin: number, tout: number, calls: number) => {
    const cur = by.get(agent) ?? { agent, tokensIn: 0, tokensOut: 0, calls: 0 };
    by.set(agent, { agent, tokensIn: cur.tokensIn + tin, tokensOut: cur.tokensOut + tout, calls: cur.calls + calls });
  };
  for (const { rec } of await readCalls([{ name: '', dir }])) add(rec.agent, rec.tokensIn, rec.tokensOut, 1);
  for (const p of parts) add('build', Math.max(0, p.tokensIn - (p.cacheReadTokens ?? 0)), p.tokensOut, 1);
  const byAgent = [...by.values()].sort((x, y) => y.tokensIn + y.tokensOut - (x.tokensIn + x.tokensOut));
  return { tokensIn: byAgent.reduce((n, a) => n + a.tokensIn, 0), tokensOut: byAgent.reduce((n, a) => n + a.tokensOut, 0), byAgent };
}

/** Dữ liệu dự án cho M2, M3 (điểm duyệt) và M4; null khi thư mục không có dự án AIPSO. */
const TestRun = ProjectViewSchema.shape.testRun.unwrap();

/** Có phần nào build lại sau lần kiểm thử: kết quả cũ không còn nói về mã hiện tại (S2-150). */
async function builtAfter(root: string, at: string): Promise<boolean> {
  const parts = await readdir(join(root, 'modules')).catch(() => [] as string[]);
  const times = await Promise.all(parts.map((p) => stat(join(root, 'modules', p, 'module.json')).then((s) => s.mtimeMs, () => 0)));
  return times.some((t) => t > Date.parse(at));
}

export async function readProjectView(dir: string): Promise<ProjectView | null> {
  const store = new AipsoStore(dir);
  const project = await store.readJson(STORE_PATHS.project, ProjectFile).catch(() => null);
  if (!project) return null;
  const run = await store.readJson(STORE_PATHS.runOptions, RunOptions).catch(() => null);
  const proposal = await art(store, ARTIFACT_PATHS.proposal, Proposal);
  const answers = await store.readJson(STORE_PATHS.answers, Answers).catch(() => null);
  const design = await store.readJson(ARTIFACT_PATHS.design, artifactOf(z.unknown())).catch(() => null);
  const approvals = await store.readJson(ARTIFACT_PATHS.approvals, Approvals).catch(() => null);
  const scaffold = (await art(store, ARTIFACT_PATHS.scaffold, ScaffoldReport))?.data ?? null;
  return {
    dir,
    name: project.name,
    runMode: run?.runMode ?? 'auto',
    proposal,
    // Câu hỏi nối tiếp vòng 2 và vòng 3 (mức Nâng cao) hiện chung một khối ở M2.
    followups: await followupsOf(store),
    coverage: (await art(store, ARTIFACT_PATHS.coverage, Coverage))?.data ?? null,
    skillCandidates: (await art(store, ARTIFACT_PATHS.skills, SkillCandidates))?.data ?? null,
    skillsPicked: answers && proposal && answers.proposalHash === proposal.hash ? (answers.skills ?? null) : null,
    confirmed: (await art(store, ARTIFACT_PATHS.confirmed, Confirmed))?.data ?? null,
    answers: answers && proposal && answers.proposalHash === proposal.hash ? answers.answers : null,
    review: (await art(store, ARTIFACT_PATHS.review, QualityReview))?.data ?? null,
    criticReview: (await art(store, ARTIFACT_PATHS.criticReview, CriticReview))?.data ?? null,
    fixedIssues: await fixedIssues(store, (await art(store, ARTIFACT_PATHS.criticReview, CriticReview))?.data.issues ?? []),
    architecture: (await art(store, ARTIFACT_PATHS.architecture, ArchitectureDoc))?.data ?? null,
    archReview: (await art(store, ARTIFACT_PATHS.archReview, ArchReview))?.data ?? null,
    ...(await uiView(store, approvals)),
    designHash: design?.meta.hash ?? null,
    designApproved: !!design && approvals?.design?.hash === design.meta.hash,
    scaffold,
    g3: (await art(store, ARTIFACT_PATHS.g3, G3Report))?.data ?? null,
    ...(await (async () => {
      const build = await buildView(store, run?.workers ?? 3);
      return { build, usage: await projectUsage(dir, build.parts), cost: projectCost(store.root, build.parts) };
    })()),
    reqs: await reqsView(dir, store),
    advice: await store.readJson(STORE_PATHS.advice, Advice).catch(() => null),
    deploy: await deployView(dir),
    ...(await store.readJson(STORE_PATHS.testRun, TestRun).then(async (testRun) => (testRun && !(await builtAfter(store.root, testRun.at)) ? { testRun } : {})).catch(() => ({}))),
    files: scaffold ? await khungFiles(join(dir, scaffold.outDir)) : [],
    ...(scaffold ? { seo: await seoCheck(join(dir, scaffold.outDir)) } : {}),
    options: run ? { runMode: run.runMode, workers: run.workers, buildAfterScaffold: run.buildAfterScaffold, compareUi: run.compareUi !== false, ...(run.acceptance === false ? { acceptance: false } : {}), ...(run.testLevels ? { testLevels: run.testLevels } : {}), agents: { accept: run.agents.accept, critic: run.agents.critic } } : null,
    extracted: (await art(store, ARTIFACT_PATHS.extracted, Extracted))?.data ?? null,
    businessTerms: await art(store, ARTIFACT_PATHS.domain, DomainModel).then((d) => (d ? businessTermsOf(d.data) : [])),
    ...(await changesView(dir, store, project)),
  };
}

/** Yêu cầu bổ sung (S2-75): đã xong 4 bước chưa, danh sách CR, phần hiểu của CR đang chờ duyệt ở M2. */
async function changesView(dir: string, store: AipsoStore, project: ProjectFile): Promise<Pick<ProjectView, 'done4' | 'changes' | 'changeIntake'>> {
  const changes = await listChanges(dir);
  const open = changes.find((c) => c.status === 'queued' || c.status === 'running' || c.status === 'paused' || c.status === 'failed');
  const intake = open ? await store.readJson(STORE_PATHS.intake(open.id), artifactOf(ChangeIntake)).catch(() => null) : null;
  const waiting = !!open && !!intake && !(await intakeApproved(dir, open.id));
  return {
    done4: Object.values(project.steps).every((s) => s === 'done'),
    changes,
    changeIntake: waiting ? { id: open!.id, intake: intake!.data } : null,
  };
}

/**
 * Lưu lựa chọn ở M2 (bộ chức năng, câu trả lời, khóa stack) gắn với bản đề xuất đang xem.
 * Xóa spec/confirmed.json để Agent tổng chốt lại theo lựa chọn mới khi chạy tiếp.
 */
export async function saveM2(dir: string, features: Feature[], answers: Record<string, string>, now: Date, skills?: string[]): Promise<void> {
  const store = new AipsoStore(dir);
  const proposal = await art(store, ARTIFACT_PATHS.proposal, Proposal);
  if (!proposal) throw new Error('Chưa có đề xuất của Spec Agent để xác nhận.');
  await store.writeJson(STORE_PATHS.features, { features });
  await store.writeJson(STORE_PATHS.answers, Answers.parse({ answers, stackLocked: true, proposalHash: proposal.hash, confirmedAt: now.toISOString(), ...(skills ? { skills } : {}) }));
  await rm(join(store.root, ARTIFACT_PATHS.confirmed), { force: true });
}

/** Duyệt thiết kế hiện tại (điểm duyệt FR-42). */
/** Ghi một mục duyệt, giữ nguyên các mục khác (duyệt thiết kế không xóa duyệt giao diện và ngược lại). */
async function approve(store: AipsoStore, key: 'design' | 'ui', hash: string, now: Date, extra: { arch?: string } = {}): Promise<void> {
  const prev = (await store.readJson(ARTIFACT_PATHS.approvals, Approvals).catch(() => null)) ?? {};
  await store.writeJson(ARTIFACT_PATHS.approvals, { ...prev, [key]: { hash, ...extra, approvedAt: now.toISOString() } });
}

export async function approveDesign(dir: string, now: Date): Promise<void> {
  const store = new AipsoStore(dir);
  const design = await store.readJson(ARTIFACT_PATHS.design, artifactOf(z.unknown())).catch(() => null);
  if (!design) throw new Error('Chưa có thiết kế để duyệt.');
  // Ghi kèm mã băm kiến trúc: thiết kế chạy lại mà kiến trúc giữ nguyên thì không hỏi duyệt lần nữa (L-30).
  const arch = await store.readJson(ARTIFACT_PATHS.architecture, artifactOf(z.unknown())).catch(() => null);
  await approve(store, 'design', design.meta.hash, now, arch ? { arch: arch.meta.hash } : {});
}

/** M11 "Duyệt giao diện": gắn với bản ui.json đang xem (mã băm artifact). */
export async function approveUi(dir: string, now: Date): Promise<void> {
  const store = new AipsoStore(dir);
  const ui = await store.readJson(ARTIFACT_PATHS.ui, artifactOf(z.unknown())).catch(() => null);
  if (!ui) throw new Error('Chưa có giao diện để duyệt.');
  await approve(store, 'ui', ui.meta.hash, now);
}

/** Lỗ hổng trong phiếu Phản biện đã đóng vì sửa xong, và nay không còn trong lượt đọc mới nhất. */
async function fixedIssues(store: AipsoStore, open: { target: string }[]): Promise<{ target: string; message: string }[]> {
  const files = (await store.list('issues').catch(() => [] as string[])).filter((f) => f.endsWith('.json'));
  const tickets = await Promise.all(files.map((f) => store.readJson(`issues/${f}`, Ticket).catch(() => null)));
  const still = new Set(open.map((x) => x.target));
  const out = new Map<string, { target: string; message: string }>();
  for (const t of tickets) {
    if (t?.fromAgent !== 'critic' || t.status !== 'closed' || t.resolution !== 'fixed') continue;
    for (const line of t.detail.split('\n')) {
      const m = /^\[[^\]]*\] ([A-Z]{1,5}[-A-Z0-9]*): (.*?)(?: Cách sửa: .*)?$/.exec(line);
      if (m && !still.has(m[1]!)) out.set(`${m[1]}|${m[2]}`, { target: m[1]!, message: m[2]! });
    }
  }
  return [...out.values()];
}

/** M3 "Sửa lỗ hổng": mở phiếu của người dùng cho mọi lỗ hổng còn ghi nhận. Đã có phiếu chưa sửa xong thì không mở trùng. */
export async function requestCriticFix(dir: string, now: Date, index?: number): Promise<number> {
  const store = new AipsoStore(dir);
  const all = (await store.readJson(ARTIFACT_PATHS.criticReview, artifactOf(CriticReview))).data;
  // "Sửa lỗi này": chỉ gửi đúng lỗi ở dòng đã bấm.
  const review = index === undefined ? all : { ...all, issues: all.issues.slice(index, index + 1) };
  const ids = (await store.list('issues')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));
  const old = await Promise.all(ids.map((id) => store.readJson(`issues/${id}.json`, Ticket).catch(() => null)));
  if (old.some((t) => t?.byUser && t.status === 'open')) return 0;
  const tickets = ticketsFromReview(review, ids, now.toISOString());
  for (const t of tickets) await store.writeJson(`issues/${t.id}.json`, index === undefined ? t : { ...t, only: true });
  return tickets.length;
}

/** M3: chọn mẫu kiến trúc (chỉ mẫu AIPSO biết; Agent Kiến trúc kiểm lại). */
export async function chooseArch(dir: string, pattern: string): Promise<void> {
  await new AipsoStore(dir).writeJson(STORE_PATHS.archChoice, { pattern });
}

/** M11 "Vẽ thêm" (C3): thêm route vào danh sách trang vẽ thêm (không trùng). */
export async function addUiPage(dir: string, route: string): Promise<void> {
  const store = new AipsoStore(dir);
  const cur = (await store.readJson(STORE_PATHS.uiExtraPages, z.object({ pages: z.array(z.string()) })).catch(() => null))?.pages ?? [];
  if (!cur.includes(route)) await store.writeJson(STORE_PATHS.uiExtraPages, { pages: [...cur, route] });
}

/** Trang của thiết kế chưa có mockup và chưa được yêu cầu vẽ thêm (cùng luật chọn trang với bản tóm tắt giao diện). */
async function morePages(store: AipsoStore): Promise<{ route: string; name: string }[]> {
  const design = await store.readJson(ARTIFACT_PATHS.design, artifactOf(z.object({ iface: z.object({ pages: z.array(z.object({ route: z.string(), name: z.string(), layout: z.string(), requirements: z.array(z.string()).default([]) })) }) }))).catch(() => null);
  if (!design) return [];
  const brief = await store.readJson(ARTIFACT_PATHS.uiBrief, artifactOf(z.object({ pages: z.array(z.object({ route: z.string().default('') })) }))).catch(() => null);
  const extra = (await store.readJson(STORE_PATHS.uiExtraPages, z.object({ pages: z.array(z.string()) })).catch(() => null))?.pages ?? [];
  const drawn = new Set([...(brief?.data.pages.map((p) => p.route) ?? []), ...extra]);
  return design.data.iface.pages.filter((p) => p.route !== '*' && p.route !== '/' && p.layout !== 'auth' && p.requirements.some((r) => /^R\d+$/.test(r)) && !drawn.has(p.route)).map((p) => ({ route: p.route, name: p.name }));
}

/**
 * M11: đổi màu giao diện theo SRS. Ghi input/ui-colors.json (build đọc để khớp mockup), viết lại khối màu của mockup và
 * chụp lại. Không sửa ui.json nên đội Agent không coi là đầu vào đổi, không vẽ lại.
 */
export async function recolorProject(dir: string, colors: Record<string, string>, o: { skillsDir: string; browser: string | null; inspect?: Parameters<typeof recolorUi>[0]['inspect'] }): Promise<void> {
  const store = new AipsoStore(dir);
  const ui = (await art(store, ARTIFACT_PATHS.ui, UiDoc))?.data ?? (await art(store, ARTIFACT_PATHS.uiDirection, UiDirections))?.data;
  const base = ui?.directions.find((d) => d.id === SRS_STYLE)?.tokens.colors as SrsColors | undefined;
  if (!ui || !base) return;
  const picked = pickColors(colors);
  await store.writeJson(STORE_PATHS.uiColors, picked);
  await recolorUi({ uiDir: join(store.root, 'design', 'ui'), direction: SRS_STYLE, pages: ui.pages, base, colors: picked, ...o });
}

/** M11: chọn hướng phong cách. */
export async function chooseUi(dir: string, direction: string): Promise<void> {
  await new AipsoStore(dir).writeJson(STORE_PATHS.uiChoice, { direction });
}

/**
 * M11: yêu cầu sửa bằng lời (là dữ liệu cho Agent UX/UI). scope 'business': người dùng xác nhận yêu cầu đổi nghiệp vụ
 * (vd. "thêm size XL") → mở phiếu cho Spec và Mô hình nghiệp vụ sửa tại nguồn (SRS mục 2.2); Chạy tiếp thì hai Agent đó
 * làm lại theo phiếu, rồi Thiết kế, UX/UI, Dựng khung làm lại theo. Trước đây chỉ Agent UX/UI nhận nên khung không đổi.
 */
export async function requestUi(dir: string, text: string, now: Date, scope: 'ui' | 'business' = 'ui'): Promise<void> {
  const store = new AipsoStore(dir);
  await store.appendJsonl(STORE_PATHS.uiRequests, { text, at: now.toISOString() });
  if (scope !== 'business') return;
  const ids = (await store.list('issues')).map((f) => /^T-(\d+)\.json$/.exec(f)?.[1]).filter((x): x is string => !!x).map(Number);
  let no = Math.max(0, ...ids);
  for (const owner of ['spec', 'domain'] as const) {
    const id = `T-${String(++no).padStart(3, '0')}`;
    const tk: Ticket = {
      id,
      scope: 'agent',
      fromAgent: 'orchestrator',
      toAgent: owner,
      fromModule: null,
      toModule: null,
      artifact: owner,
      severity: 'major',
      title: 'Người dùng yêu cầu đổi nghiệp vụ ở M11',
      detail: changeTicketDetail(text),
      status: 'open',
      round: 0,
      createdAt: now.toISOString(),
      closedAt: null,
    };
    await store.writeJson(STORE_PATHS.issue(id), Ticket.parse(tk));
  }
}

/** Ảnh chụp mockup hợp lệ (work/<hướng>/<trang>/<khung>-fold.jpg trong .aipso/design/ui), không đi ra ngoài thư mục. */
const SHOT_PATH = /^work\/[a-z][a-z-]*\/[a-z][a-z-]*\/(desktop|mobile|tablet)-fold\.jpg$/;

async function shotsOf(root: string, paths: string[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const p of [...new Set(paths)].filter((x) => SHOT_PATH.test(x))) {
    const bytes = await readFile(join(root, 'design/ui', p)).catch(() => null);
    if (bytes) out[p] = `data:image/jpeg;base64,${bytes.toString('base64')}`;
  }
  return out;
}

/** M11: ảnh của tab người dùng vừa mở (webview xin theo nhu cầu, tối đa 8 ảnh mỗi lần). */
export async function readUiShots(dir: string, paths: string[]): Promise<Record<string, string>> {
  return shotsOf(new AipsoStore(dir).root, paths.slice(0, 8));
}

/** Giao diện cho M11/M4: ui.json (hoặc 3 hướng khi chưa chọn), ảnh chụp dạng data URI (CSP cho phép img-src data:). */
async function uiView(store: AipsoStore, approvals: Approvals | null) {
  const full = await art(store, ARTIFACT_PATHS.ui, UiDoc);
  const dirs = full ? null : await art(store, ARTIFACT_PATHS.uiDirection, UiDirections);
  const ui: UiDoc | null = full?.data ?? (dirs ? { ...dirs.data, chosen: null } : null);
  if (!ui) return { ui: null };
  // Chỉ ảnh trang đầu của mỗi hướng (thẻ hướng, M4, trang mở mặc định): vẽ đủ mọi trang thì gửi cả bộ ảnh dạng data URI
  // mỗi lần cập nhật view lên tới vài MB (S2-80). Ảnh trang khác webview xin khi mở tab (readUiShots).
  const firsts = ui.directions.map((d) => ui.pages.find((p) => p.direction === d.id && p.id !== 'bo-nhan-dien') ?? ui.pages.find((p) => p.direction === d.id)).filter((p): p is UiDoc['pages'][number] => !!p);
  const uiShots = await shotsOf(store.root, firsts.flatMap((p) => p.check.shots.filter((x) => x.w !== 768).map((x) => x.path)));
  const choice = await readFile(join(store.root, STORE_PATHS.uiChoice), 'utf8').then((t) => (JSON.parse(t) as { direction?: unknown }).direction).catch(() => null);
  const uiChoice = typeof choice === 'string' && ui.directions.some((d) => d.id === choice) ? choice : null;
  // Lỗi không phải của trang (font AIPSO tự thay, luật trang chủ ở trang khác) không hiện "Chưa đạt" ở M11 (L-51).
  const landing = ui.pages.find((p) => p.id !== 'bo-nhan-dien')?.id;
  const shown = { ...ui, pages: ui.pages.map((p) => ({ ...p, check: { ...p.check, fails: realFails(p.check.fails, p.id === landing) } })) };
  // Giao diện theo SRS (S2-134): M11 cho đổi màu tại chỗ.
  const base = ui.directions.find((d) => d.id === SRS_STYLE)?.tokens.colors;
  const uiSrsColors = base ? { base, current: { ...base, ...pickColors(await store.readJson(STORE_PATHS.uiColors, z.record(z.string(), z.unknown())).catch(() => null)) } } : undefined;
  return { ui: shown, ...(uiSrsColors ? { uiSrsColors } : {}), uiShots, uiChoice, uiApproved: !!full && approvals?.ui?.hash === full.hash, uiMorePages: await morePages(store) };
}
