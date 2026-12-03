import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { downloadVerified, findUpdate, type GitHubApi } from './updater.js';

const NEW = 'b'.repeat(40);
const OLD = 'a'.repeat(7);
const vsix = new TextEncoder().encode('noi dung vsix');
const sum = createHash('sha256').update(vsix).digest('hex');

const release = (over: Record<string, unknown> = {}) => ({
  tag_name: 'develop-moi-nhat',
  target_commitish: NEW,
  assets: [
    { id: 11, name: `aipso-develop-${NEW.slice(0, 7)}.vsix`, size: vsix.length },
    { id: 12, name: 'SHA256SUMS.txt', size: 90 },
  ],
  ...over,
});

function fakeApi(routes: Record<string, { status: number; json?: unknown; bytes?: Uint8Array }>): GitHubApi & { calls: string[] } {
  const calls: string[] = [];
  const api = (async (path: string) => {
    calls.push(path);
    return routes[path] ?? { status: 404 };
  }) as GitHubApi & { calls: string[] };
  api.calls = calls;
  return api;
}

const R = 'repos/Congtai308/ai-driven-project-scaffolding';
const releaseRoute = `${R}/releases/tags/develop-moi-nhat`;

describe('findUpdate', () => {
  it('bản trên Releases mới hơn bản đang chạy thì báo có bản mới', async () => {
    const api = fakeApi({ [releaseRoute]: { status: 200, json: release() }, [`${R}/compare/${OLD}...${NEW}`]: { status: 200, json: { status: 'ahead' } } });
    expect(await findUpdate(api, OLD)).toEqual({ sha: NEW.slice(0, 7), assetId: 11, assetName: `aipso-develop-${NEW.slice(0, 7)}.vsix`, sumsId: 12 });
  });

  it('đang chạy đúng bản đó thì không báo', async () => {
    const api = fakeApi({ [releaseRoute]: { status: 200, json: release() } });
    expect(await findUpdate(api, NEW.slice(0, 7))).toBeNull();
    expect(api.calls).toEqual([releaseRoute]);
  });

  it('bản trên Releases cũ hơn bản đang chạy thì không báo', async () => {
    const api = fakeApi({ [releaseRoute]: { status: 200, json: release() }, [`${R}/compare/${OLD}...${NEW}`]: { status: 200, json: { status: 'behind' } } });
    expect(await findUpdate(api, OLD)).toBeNull();
  });

  it('bản build không rõ commit (chạy từ mã nguồn) thì không kiểm', async () => {
    const api = fakeApi({});
    expect(await findUpdate(api, 'dev')).toBeNull();
    expect(api.calls).toEqual([]);
  });

  it('chưa có bản phát hành hoặc thiếu file thì không báo', async () => {
    expect(await findUpdate(fakeApi({}), OLD)).toBeNull();
    const noSums = release({ assets: [{ id: 11, name: 'aipso-develop-bbbbbbb.vsix', size: 1 }] });
    expect(await findUpdate(fakeApi({ [releaseRoute]: { status: 200, json: noSums } }), OLD)).toBeNull();
  });
});

describe('downloadVerified', () => {
  const info = { sha: 'bbbbbbb', assetId: 11, assetName: 'aipso-develop-bbbbbbb.vsix', sumsId: 12 };
  const sums = (h: string) => new TextEncoder().encode(`${h}  ./aipso-develop-bbbbbbb.vsix\n`);

  it('checksum khớp thì trả nội dung file', async () => {
    const api = fakeApi({ [`${R}/releases/assets/11`]: { status: 200, bytes: vsix }, [`${R}/releases/assets/12`]: { status: 200, bytes: sums(sum) } });
    expect(await downloadVerified(api, info)).toEqual(vsix);
  });

  it('checksum không khớp thì từ chối, không cài', async () => {
    const api = fakeApi({ [`${R}/releases/assets/11`]: { status: 200, bytes: vsix }, [`${R}/releases/assets/12`]: { status: 200, bytes: sums('0'.repeat(64)) } });
    await expect(downloadVerified(api, info)).rejects.toThrow(/checksum/i);
  });
});
