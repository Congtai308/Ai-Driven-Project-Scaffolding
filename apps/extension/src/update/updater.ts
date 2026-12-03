import { createHash } from 'node:crypto';
import { z } from 'zod';

/** Repo phát hành bản thử nghiệm (CI/CD tự đăng sau mỗi lần merge vào develop). */
export const UPDATE_REPO = 'Congtai308/ai-driven-project-scaffolding';
export const UPDATE_TAG = 'develop-moi-nhat';

/** Gọi GitHub REST: path không có dấu / đầu. `binary` thì trả bytes thay vì JSON. */
export type GitHubApi = (path: string, binary?: boolean) => Promise<{ status: number; json?: unknown; bytes?: Uint8Array }>;

export type UpdateInfo = { sha: string; assetId: number; assetName: string; sumsId: number };

const Release = z.object({
  target_commitish: z.string().regex(/^[0-9a-f]{40}$/),
  assets: z.array(z.object({ id: z.number().int(), name: z.string() })),
});
const Compare = z.object({ status: z.enum(['ahead', 'behind', 'identical', 'diverged']) });

/**
 * Bản trên Releases có mới hơn bản đang chạy không.
 * `currentSha` là commit lúc build extension; bản chạy từ mã nguồn không có commit nên không kiểm.
 */
export async function findUpdate(api: GitHubApi, currentSha: string): Promise<UpdateInfo | null> {
  if (!/^[0-9a-f]{7,40}$/.test(currentSha)) return null;
  const rel = await api(`repos/${UPDATE_REPO}/releases/tags/${UPDATE_TAG}`);
  if (rel.status !== 200) return null;
  const parsed = Release.safeParse(rel.json);
  if (!parsed.success) return null;
  const target = parsed.data.target_commitish;
  if (target.startsWith(currentSha)) return null;
  const vsix = parsed.data.assets.find((a) => /^aipso-develop-[0-9a-f]+\.vsix$/.test(a.name));
  const sums = parsed.data.assets.find((a) => a.name === 'SHA256SUMS.txt');
  if (!vsix || !sums) return null;
  const cmp = await api(`repos/${UPDATE_REPO}/compare/${currentSha}...${target}`);
  const c = cmp.status === 200 ? Compare.safeParse(cmp.json) : null;
  if (!c?.success || c.data.status !== 'ahead') return null;
  return { sha: target.slice(0, 7), assetId: vsix.id, assetName: vsix.name, sumsId: sums.id };
}

/** Tải file .vsix và kiểm SHA-256 với SHA256SUMS.txt của cùng bản phát hành; không khớp thì từ chối. */
export async function downloadVerified(api: GitHubApi, info: UpdateInfo): Promise<Uint8Array> {
  const [file, sums] = await Promise.all([
    api(`repos/${UPDATE_REPO}/releases/assets/${info.assetId}`, true),
    api(`repos/${UPDATE_REPO}/releases/assets/${info.sumsId}`, true),
  ]);
  if (file.status !== 200 || !file.bytes || sums.status !== 200 || !sums.bytes) throw new Error('Không tải được bản cập nhật từ GitHub.');
  const expected = new TextDecoder()
    .decode(sums.bytes)
    .split('\n')
    .map((l) => l.trim().split(/\s+/))
    .find(([, name]) => name?.replace(/^\.\//, '') === info.assetName)?.[0];
  const actual = createHash('sha256').update(file.bytes).digest('hex');
  if (!expected || expected.toLowerCase() !== actual) throw new Error('Checksum của bản cập nhật không khớp, đã hủy cài đặt.');
  return file.bytes;
}
