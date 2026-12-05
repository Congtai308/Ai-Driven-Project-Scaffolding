import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ARTIFACT_PATHS, GithubRecord, ProjectFile, STORE_PATHS, type GithubView } from '@aipco/contracts';
import { AipsoStore } from '../store/aipso-store.js';
import { readRepo } from './git.js';
import { repoName } from './push.js';

/** Thông tin khung để đẩy: tên, slug, thư mục khung, số chức năng đã chốt (không cần đọc cả ProjectView). */
export async function khungOf(dir: string): Promise<{ name: string; slug: string | null; khungDir: string | null; features: number }> {
  const store = new AipsoStore(dir);
  const project = await store.readJson(STORE_PATHS.project, ProjectFile).catch(() => null);
  const raw = async (rel: string) => JSON.parse(await readFile(join(store.root, rel), 'utf8').catch(() => '{}')) as { data?: Record<string, unknown> };
  const scaffold = (await raw(ARTIFACT_PATHS.scaffold)).data as { slug?: string; outDir?: string } | undefined;
  const confirmed = (await raw(ARTIFACT_PATHS.confirmed)).data as { features?: unknown[] } | undefined;
  return {
    name: project?.name ?? '',
    slug: scaffold?.slug ?? null,
    khungDir: scaffold?.outDir ? (scaffold.outDir === '.' ? dir : join(dir, scaffold.outDir)) : null,
    features: confirmed?.features?.length ?? 0,
  };
}

/** Trạng thái tạm của M5 trong phiên (đang đẩy, lỗi, thông báo, kết quả quét gần nhất). */
export interface GithubMemo {
  busy: string | null;
  error: string | null;
  notice: string | null;
  scan: { ok: boolean; findings: string[] } | null;
}

/** Dữ liệu M5 cho dự án đang làm. */
export async function buildGithubView(dir: string | null, memo: GithubMemo): Promise<GithubView> {
  const base = { git: null, record: null, repoName: null, ...memo };
  if (!dir) return { project: null, ...base };
  const k = await khungOf(dir);
  const project = { name: k.name, slug: k.slug, khungDir: k.khungDir };
  if (!k.khungDir) return { project, ...base };
  return {
    project,
    ...base,
    git: await readRepo(k.khungDir).catch(() => null),
    record: await new AipsoStore(dir).readJson(STORE_PATHS.github, GithubRecord).catch(() => null),
    repoName: k.slug ? repoName(k.slug) : null,
  };
}
