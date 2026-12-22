import type { LlmImage } from '@aipco/llm';
import { asData, DATA_RULE, LEVEL_HINT, MAX_FORMAT_RETRIES } from '../llm-task';
import type { AgentContext } from '../types';

/**
 * Trần token ra của bước vẽ/sửa giao diện. Một trang HTML đầy đủ ~25–30k token; ở trần 32k Claude CLI tự viết
 * tiếp sang lượt mới và kết quả mất khối html (đo thật 04/12, Task 2), nên dùng 64k.
 */
export const UX_MAX_TOKENS = 64_000;

export interface AskHtmlSpec {
  promptVersion: string;
  system: string;
  /** Dữ liệu đặt giữa <du_lieu> (đề tài, trang, yêu cầu sửa của người dùng…): chỉ là dữ liệu. */
  data: unknown;
  /** Lời giao việc thêm sau dữ liệu (HTML lượt trước, báo cáo đo). */
  text?: string;
  images?: LlmImage[];
  maxTokens?: number;
  /**
   * Bản HTML đang sửa (bước tự sửa, sửa theo yêu cầu): AI được trả các khối vá <replace><old>…</old><new>…</new></replace>
   * thay cho cả file, ít token ra hơn nhiều (S2-80; trước đây prompt sửa đã hứa khối vá mà code không đọc).
   */
  base?: string;
}

/** Tách <notes> và khối html; null khi thiếu khối hoặc HTML bị cắt (không có </html>). */
export function pickHtml(text: string): { html: string; notes: string } | null {
  const html = text.match(/```html\s*([\s\S]*?)```/)?.[1]?.trim();
  if (!html || !/<\/html>\s*$/i.test(html)) return null;
  return { html, notes: notesOf(text) };
}

const notesOf = (text: string) => text.match(/<notes>([\s\S]*?)<\/notes>/)?.[1]?.trim() ?? '';
const PATCH = /<replace>\s*<old>([\s\S]*?)<\/old>\s*<new>([\s\S]*?)<\/new>\s*<\/replace>/g;

/** Áp các khối vá lên bản gốc. Mỗi đoạn cũ phải có đúng một chỗ; sai thì trả lỗi để AI gửi lại (không áp nửa vời). */
export function applyPatches(base: string, text: string): { html: string } | { error: string } | null {
  const patches = [...text.matchAll(PATCH)].map((m) => ({ old: m[1]!, neu: m[2]! }));
  if (!patches.length) return null;
  let html = base;
  for (const p of patches) {
    const at = html.indexOf(p.old);
    if (!p.old || at < 0) return { error: `không tìm thấy đoạn cũ "${p.old.slice(0, 80)}" trong bản hiện tại (chép nguyên văn từng ký tự)` };
    if (html.indexOf(p.old, at + 1) >= 0) return { error: `đoạn cũ "${p.old.slice(0, 80)}" xuất hiện nhiều chỗ; lấy dài hơn để chỉ có một chỗ` };
    html = html.slice(0, at) + p.neu + html.slice(at + p.old.length);
  }
  return { html };
}

/** Một lượt AI viết HTML mockup, gọi lại tối đa 3 lần khi sai định dạng, bị cắt hoặc khối vá không áp được. */
export async function askHtml(ctx: AgentContext, a: AskHtmlSpec): Promise<{ html: string; notes: string }> {
  const hint = LEVEL_HINT[ctx.level];
  const system = [a.system, DATA_RULE, ...(hint ? [hint] : [])].join('\n\n');
  const base = [`<du_lieu>${asData(a.data)}</du_lieu>`, ...(a.text ? [a.text] : []), ...(ctx.feedback.length ? [`<phan_hoi>\n${ctx.feedback.map((f) => `- ${f}`).join('\n')}\n</phan_hoi>`] : [])].join('\n\n');
  let user = base;
  // Lần trước cùng prompt này đã hỏng: bỏ qua cache (L-36).
  let fresh = !!ctx.stuck && ctx.feedback.length > 0;
  for (let i = 1; i <= MAX_FORMAT_RETRIES; i++) {
    const res = await ctx.call({ promptVersion: a.promptVersion, system, user, maxTokens: a.maxTokens ?? UX_MAX_TOKENS, ...(a.images?.length ? { images: a.images } : {}), ...(fresh ? { fresh: true } : {}) });
    const p = pickHtml(res.text);
    if (p) return p;
    const patched = a.base !== undefined ? applyPatches(a.base, res.text) : null;
    if (patched && 'html' in patched) return { html: patched.html, notes: notesOf(res.text) };
    const before = user;
    user = patched
      ? `${base}\n\n<loi_dinh_dang>\nKhối vá lần trước không áp được: ${patched.error}. Gửi lại các khối vá đúng, hoặc cả file trong một khối \`\`\`html.\n</loi_dinh_dang>`
      : `${base}\n\n<loi_dinh_dang>\nLần trước thiếu khối \`\`\`html hoặc HTML bị cắt (không kết thúc bằng </html>)${a.base !== undefined ? ', và không có khối vá <replace>' : ''}. Trả lại <notes> ngắn và ${a.base !== undefined ? 'các khối vá, hoặc ' : ''}MỘT file HTML đầy đủ trong một khối \`\`\`html.\n</loi_dinh_dang>`;
    fresh = fresh || user === before;
  }
  throw new Error(`Agent UX/UI trả HTML sai định dạng hoặc bị cắt ${MAX_FORMAT_RETRIES} lần liền`);
}
