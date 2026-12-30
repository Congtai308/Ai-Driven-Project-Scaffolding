import { type TestLevel, LLM_AGENTS, MODEL_PRESETS, modelInfo, ModelPreset, NewProjectForm, type AgentModels, SRS_STYLE, WEB_STYLES } from '@aipco/contracts';

/** Ô tick Agent ở M1: thiếu hoặc sai kiểu thì bật (giữ chất lượng như trước); Agent Test chỉ bật khi tick (S2-83). */
function agentsOf(v: unknown): { accept: boolean; critic: boolean; ux: boolean; test: boolean } {
  const a = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  return { accept: a.accept !== false, critic: a.critic !== false, ux: a.ux !== false, test: a.test === true };
}

export type DraftResult = { ok: true; form: NewProjectForm } | { ok: false; errors: Record<string, string> };

const str = (v: unknown) => (typeof v === 'string' ? v : '');

/** Ô số: trống = null (không giới hạn); có chữ hoặc ≤ 0 = lỗi. */
function optionalInt(v: unknown): number | null | 'bad' {
  const s = str(v).trim();
  if (!s) return null;
  if (!/^\d+$/.test(s) || Number(s) <= 0) return 'bad';
  return Number(s);
}

const FIELD: Record<string, string> = { 'topic.name': 'name', 'topic.description': 'description', dir: 'dir', 'source.paths': 'docs', 'source.system': 'system' };

/**
 * Bản nháp M1 → NewProjectForm đã kiểm. Thư mục và tài liệu lấy từ giá trị extension giữ (chọn qua hộp thoại của editor),
 * không tin đường dẫn webview gửi lên.
 */
/** Ba công tắc "Bộ test" ở M1; bản nháp cũ không có thì bảo mật bật, hai phần kia tắt. */
const levelsOf = (d: Record<string, unknown>): TestLevel[] => [
  ...(d.testEdge === true ? ['edge' as const] : []),
  ...(d.testUi === true ? ['ui' as const] : []),
  ...(d.testSecurity === false ? [] : ['security' as const]),
];

export function formFromDraft(d: Record<string, unknown>, dir: string | null, docs: string[], mockup?: string): DraftResult {
  const errors: Record<string, string> = {};
  const budgetTokens = optionalInt(d.budgetTokens);
  const budgetMinutes = optionalInt(d.budgetMinutes);
  if (budgetTokens === 'bad') errors.budgetTokens = 'Nhập số nguyên dương hoặc để trống (không giới hạn)';
  if (budgetMinutes === 'bad') errors.budgetMinutes = 'Nhập số phút nguyên dương hoặc để trống (không giới hạn)';

  const preset = ModelPreset.catch('balanced').parse(d.preset);
  const picked = (d.models && typeof d.models === 'object' ? d.models : {}) as Record<string, unknown>;
  const models: Partial<AgentModels> = {};
  for (const agent of LLM_AGENTS) {
    const m = str(picked[agent]).trim() || MODEL_PRESETS[preset][agent];
    if (!modelInfo(m)) errors[`models.${agent}`] = `Model "${m}" không có trong bảng năng lực`;
    else if (m !== MODEL_PRESETS[preset][agent]) models[agent] = m;
  }

  const kind = d.sourceKind === 'docs' ? 'docs' : 'knowledge';
  const wishes = wishesOf(d.skillWishes).skillWishes ?? [];
  if (wishes.length > 10) errors.skillWishes = 'Tối đa 10 ý, mỗi dòng một ý';
  // Phong cách web quyết luôn phong cách khung (preset và tone); bộ màu chỉ có nghĩa khi đã chọn phong cách.
  const web = WEB_STYLES.find((s) => s.id === d.webStyle);
  const palette = str(d.webPalette).toLowerCase();
  const srs = d.webStyle === SRS_STYLE;
  if (srs && kind !== 'docs') errors.webStyle = 'Theo giao diện trong SRS cần "Bắt đầu từ: Tài liệu"';
  else if (srs && !agentsOf(d.agents).ux) errors.webStyle = 'Theo giao diện trong SRS cần bật Agent UX/UI';
  if (mockup && !agentsOf(d.agents).ux) errors.mockup = 'Có mockup mẫu thì cần bật Agent UX/UI (hoặc bỏ mockup)';
  const look = srs ? { webStyle: SRS_STYLE, uiStyle: d.uiStyle } : web ? { webStyle: web.id, ...(palette ? { webPalette: palette } : {}), uiStyle: web.uiStyle } : { uiStyle: d.uiStyle };
  const candidate = {
    topic: { name: str(d.name).trim(), description: str(d.description).trim(), ...look, autoUi: d.autoUi === true, ...(d.ui3d === true ? { ui3d: true } : {}), ...(d.uiPagesAll === false ? { uiPages: 'main' as const } : {}), ...wishesOf(d.skillWishes) },
    source: kind === 'docs' ? { kind, paths: docs } : { kind, system: str(d.system).trim() },
    dir: dir ?? '',
    run: { runMode: d.runMode === 'review' ? 'review' : 'auto', budgetTokens: budgetTokens === 'bad' ? null : budgetTokens, budgetMinutes: budgetMinutes === 'bad' ? null : budgetMinutes, workers: Number(str(d.workers) || 3), buildAfterScaffold: d.buildAfterScaffold === true, compareUi: d.compareUi !== false, agents: agentsOf(d.agents), acceptance: agentsOf(d.agents).test, askLevel: d.askLevel === 'advanced' ? 'advanced' : 'basic', testLevels: levelsOf(d) },
    preset,
    models,
    ...(mockup ? { mockup } : {}),
  };
  const r = NewProjectForm.safeParse(candidate);
  if (!r.success) {
    for (const i of r.error.issues) {
      const key = FIELD[i.path.join('.')] ?? i.path.join('.');
      if (key === 'name') errors.name ??= i.message;
      else if (key === 'description') errors.description ??= 'Mô tả ngắn cần 10–4000 ký tự';
      else if (key === 'dir') errors.dir ??= 'Chọn thư mục dự án';
      else if (key === 'docs') errors.docs ??= 'Chọn ít nhất một tài liệu yêu cầu';
      else errors[key] ??= i.message;
    }
  }
  if (Object.keys(errors).length || !r.success) return { ok: false, errors };
  return { ok: true, form: r.data };
}

/** Ô "Skill muốn thêm" ở M1: mỗi dòng một ý (2–120 ký tự), bỏ dòng trống và dòng trùng. Không có ý nào thì không ghi. */
export function wishesOf(raw: unknown): { skillWishes?: string[] } {
  const list = [...new Set(String(raw ?? '').split(/\r?\n/).map((l) => l.trim().slice(0, 120)).filter((l) => l.length >= 2))];
  return list.length ? { skillWishes: list } : {};
}
