import { z } from 'zod';

/** Git của thư mục khung (M5). */
export const GitInfo = z.object({
  branch: z.string(),
  branches: z.array(z.object({ name: z.string(), commits: z.number().int().nonnegative(), merged: z.boolean(), current: z.boolean() })),
  commits: z.array(z.object({ hash: z.string(), subject: z.string(), at: z.string() })),
  /** Số file đổi chưa commit. */
  dirty: z.number().int().nonnegative(),
  remote: z.object({ owner: z.string(), name: z.string(), url: z.string() }).nullable(),
});
export type GitInfo = z.infer<typeof GitInfo>;

/** .aipso/github.json: repo AIPSO đã tạo và lần đẩy gần nhất (không có token). */
export const GithubRecord = z.object({
  owner: z.string().regex(/^[A-Za-z0-9-]{1,39}$/),
  name: z.string().regex(/^[a-z0-9-]{1,50}$/),
  url: z.string().url(),
  pushedAt: z.string(),
  commit: z.string(),
  branch: z.string(),
});
export type GithubRecord = z.infer<typeof GithubRecord>;

/** .aipso/input/github-options.json: công tắc "Cấu hình GitHub" ở M5. */
export const GithubOptions = z.object({
  /** Build đủ chức năng xong (mọi phần đạt G4) thì tự đẩy lên GitHub. */
  autoPush: z.boolean().default(false),
  /** Đẩy cả nhánh mod/<module> còn trên máy (chế độ song song) cùng nhánh chính. */
  pushModuleBranches: z.boolean().default(false),
  /** Khối Kho: tên repo tự đặt cho lần đẩy đầu (giữ đuôi -aipso), null = <slug>-aipso. */
  repoName: z.string().regex(/^[a-z0-9][a-z0-9-]{0,43}-aipso$/).nullable().default(null),
  /** Topics của repo (chữ thường, số, "-"); rỗng = bộ mặc định của AIPSO. */
  topics: z.array(z.string().regex(/^[a-z0-9][a-z0-9-]{0,49}$/)).max(20).default([]),
  /** Nhánh đẩy làm nhánh chính; null = nhánh đang đứng của khung. */
  branch: z.string().regex(/^[A-Za-z0-9._/-]{1,100}$/).nullable().default(null),
});
export type GithubOptions = z.infer<typeof GithubOptions>;
export const GITHUB_OPTIONS_PATH = 'input/github-options.json';

/** Kết quả kiểm của một phần build (bảng Nhánh ở M5): worker, G4, đã ghép hay chưa. */
export const BranchCheck = z.object({
  branch: z.string(),
  part: z.string(),
  tasks: z.array(z.string()),
  g4: z.boolean(),
  rounds: z.number().int().nonnegative(),
  commit: z.string(),
});
export type BranchCheck = z.infer<typeof BranchCheck>;

/** Dữ liệu màn M5 extension gửi xuống. */
export const GithubView = z.object({
  /** Dự án đang làm và thư mục khung; null khi chưa chọn dự án. */
  project: z.object({ name: z.string(), slug: z.string().nullable(), khungDir: z.string().nullable() }).nullable(),
  /** null: thư mục khung chưa là git repo. */
  git: GitInfo.nullable(),
  record: GithubRecord.nullable(),
  /** Tên repo sẽ tạo khi đẩy lần đầu (<slug>-aipso). */
  repoName: z.string().nullable(),
  /** Kết quả quét bí mật gần nhất (đã che giá trị). */
  scan: z.object({ ok: z.boolean(), findings: z.array(z.string()) }).nullable(),
  /** Công tắc Cấu hình GitHub (input/github-options.json). */
  options: GithubOptions,
  /** Kết quả kiểm từng phần build (G4, vòng sửa, commit) để hiện cột Worker/Kiểm tra của bảng Nhánh. */
  checks: z.array(BranchCheck),
  /** Việc đang làm (đang đẩy…) hoặc null. */
  busy: z.string().nullable(),
  error: z.string().nullable(),
  notice: z.string().nullable(),
});
export type GithubView = z.infer<typeof GithubView>;
