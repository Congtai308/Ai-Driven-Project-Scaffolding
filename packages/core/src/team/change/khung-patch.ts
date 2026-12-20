import { execFile } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Blueprint } from '@aipco/blueprint';
import type { ScaffoldReport } from '@aipco/contracts';
import { generatePackage } from '../../generate';
import type { TeamInput } from '../agents/analysis';
import { generateKhung, ticketKhungErrors, type ScaffoldWriter } from '../agents/build';
import type { SkillSource } from '../runtime/skills';
import type { AgentContext } from '../types';
import { keepCrSections } from './tasks-md';

/** Ghép 3 bên: base = khung sinh từ bản trước, ours = file hiện có (người dùng/Build đã sửa), theirs = khung sinh từ bản mới. */
export type Merge3 = (base: string, ours: string, theirs: string) => Promise<{ text: string; conflict: boolean }>;

/** Merge3 bằng `git merge-file -p --diff3` trên 3 file tạm trong `tmpRoot`; mã thoát > 0 là số chỗ xung đột. */
export function gitMerge3(tmpRoot: string): Merge3 {
  return (base, ours, theirs) =>
    new Promise((resolve, reject) => {
      const dir = mkdtempSync(join(tmpRoot, 'm-'));
      const f = (n: string, t: string) => {
        writeFileSync(join(dir, n), t);
        return join(dir, n);
      };
      const args = ['merge-file', '-p', '--diff3', '-L', 'hien-tai', '-L', 'goc', '-L', 'moi', f('ours', ours), f('base', base), f('theirs', theirs)];
      execFile('git', args, { maxBuffer: 64 * 1024 * 1024, windowsHide: true }, (err, stdout) => {
        rmSync(dir, { recursive: true, force: true });
        const code = (err as (Error & { code?: number }) | null)?.code;
        if (err && (typeof code !== 'number' || code < 0)) return reject(new Error(`git merge-file lỗi: ${err.message}`));
        resolve({ text: stdout, conflict: !!err });
      });
    });
}

/** File AIPSO không ghi khi vá (nhật ký của Build Agent, báo cáo của lần dựng khung). */
const NEVER = new Set(['DECISIONS.md', 'BAO-CAO-KHUNG.md', 'docs/BAO-CAO-DU-AN.md']);
const TASKS = 'docs/TASKS.md';

/** Đặt lại dấu tick của các task đã xong vào bản TASKS.md mới. */
function retick(text: string, done: readonly string[]): string {
  return text.replace(/^- \[ \] \*\*(T\d{2,})\b/gm, (m, id: string) => (done.includes(id) ? m.replace('[ ]', '[x]') : m));
}

/**
 * Kế hoạch vá khung (spec mục 5.3): bản mới giống bản cũ → không đụng (giữ sửa của người dùng); file chưa ai sửa → bản
 * mới; đã sửa → ghép 3 bên; xung đột → không ghi, ghi vào conflicts (phiên file chung của Build xử lý); file mới → tạo;
 * file chỉ có ở bản cũ → để nguyên. TASKS.md lấy bản mới rồi đặt lại tick của task đã xong.
 */
export async function planKhungPatch(o: {
  oldFiles: Map<string, string>;
  newFiles: Map<string, string>;
  read: (p: string) => string | null;
  merge: Merge3;
  done?: readonly string[];
}): Promise<{ writes: Map<string, string>; conflicts: string[]; created: string[] }> {
  const writes = new Map<string, string>();
  const conflicts: string[] = [];
  const created: string[] = [];
  for (const [p, nw] of o.newFiles) {
    if (NEVER.has(p)) continue;
    const old = o.oldFiles.get(p);
    const cur = o.read(p);
    if (p === TASKS) {
      const next = keepCrSections(retick(nw, o.done ?? []), cur);
      if (next !== cur) writes.set(p, next);
      continue;
    }
    if (cur === null) {
      writes.set(p, nw);
      if (old === undefined) created.push(p);
      continue;
    }
    if (nw === old || cur === nw) continue;
    if (old === undefined || cur === old) {
      if (old === undefined) conflicts.push(p);
      else writes.set(p, nw);
      continue;
    }
    const m = await o.merge(old, cur, nw);
    if (m.conflict) conflicts.push(p);
    else if (m.text !== cur) writes.set(p, m.text);
  }
  return { writes, conflicts, created };
}

/**
 * Dựng khung của yêu cầu bổ sung: sinh khung từ bản mới như luồng chính (generateKhung), nhưng vá vào khung đang có
 * (ghép 3 bên với khung sinh từ bản trước) thay vì ghi đè; không hỏi "Dựng lại khung". Xung đột ghi vào báo cáo để
 * phiên file chung của Build giải.
 */
export function scaffoldChangeRun(o: {
  input: TeamInput;
  prevBp: Blueprint;
  writer: ScaffoldWriter;
  /** Đọc file khung theo đường dẫn tương đối thư mục dự án (null: chưa có). */
  read: (p: string) => string | null;
  merge: Merge3;
  /** Mã task đã xong (giữ tick trong TASKS.md). */
  done: string[];
  /** Thư mục (tương đối khung) đặt bản AIPSO mới của file xung đột, để phiên file chung của Build gộp. */
  conflictDir?: string;
  packsDir?: string;
  skillSource?: SkillSource;
}): (ctx: AgentContext) => Promise<ScaffoldReport> {
  return async (ctx) => {
    const k = await generateKhung(ctx, o.input, o.packsDir, o.skillSource);
    const oldFiles = generatePackage(o.prevBp, { packsDir: o.packsDir }).files;
    const plan = await planKhungPatch({ oldFiles, newFiles: k.files, read: (p) => o.read(`${k.prefix}${p}`), merge: o.merge, done: o.done });
    const writes = new Map([...plan.writes].map(([p, c]) => [`${k.prefix}${p}`, c]));
    if (o.conflictDir) for (const p of plan.conflicts) writes.set(`${k.prefix}${o.conflictDir}/${p}`, k.files.get(p)!);
    const { skipped } = await o.writer.write(writes);
    k.report.validator.issues.push(...plan.conflicts.map((p) => `Xung đột ghép: ${p}`), ...skipped.map((p) => `Không ghi đè file có sẵn: ${p}`));
    ticketKhungErrors(ctx, k.errors);
    return k.report;
  };
}
