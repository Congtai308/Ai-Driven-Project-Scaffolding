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
  /** Việc đang làm (đang đẩy…) hoặc null. */
  busy: z.string().nullable(),
  error: z.string().nullable(),
  notice: z.string().nullable(),
});
export type GithubView = z.infer<typeof GithubView>;
