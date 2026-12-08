import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AipsoStore } from '../store/aipso-store.js';
import { PushError, pushToGithub, type GithubApi, type PushDeps } from './push.js';

let root: string;
let khung: string;
let bare: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'NGUYỄN CÔNG TÀI push '));
  khung = join(root, 'du-an', 'quan-ca-phe');
  bare = join(root, 'remote.git');
  await mkdir(khung, { recursive: true });
  await writeFile(join(khung, 'README.md'), '# Quán cà phê');
  execFileSync('git', ['init', '-q', '--bare', bare]);
});
afterEach(() => rm(root, { recursive: true, force: true }));

/** GitHub giả: ghi lại lời gọi; repos = repo đã có trên tài khoản. */
function fakeApi(repos: Record<string, { private: boolean }> = {}) {
  const calls: string[] = [];
  const api: GithubApi = async (method, path, body) => {
    calls.push(`${method} ${path}${body ? ` ${JSON.stringify(body)}` : ''}`);
    if (method === 'GET' && path.startsWith('/repos/')) {
      const name = path.split('/')[3]!;
      return repos[name] ? { status: 200, json: { private: repos[name]!.private, html_url: `https://github.com/nhom4/${name}` } } : { status: 404, json: {} };
    }
    if (method === 'POST' && path === '/user/repos') {
      const name = (body as { name: string }).name;
      repos[name] = { private: true };
      return { status: 201, json: { html_url: `https://github.com/nhom4/${name}` } };
    }
    return { status: 200, json: {} };
  };
  return { api, calls };
}

const deps = (over: Partial<PushDeps> = {}): PushDeps => ({
  khungDir: khung,
  store: new AipsoStore(join(root, 'du-an')),
  slug: 'quan-ca-phe',
  projectName: 'Quán Cà Phê Online',
  features: 18,
  session: async () => ({ token: 'tok', login: 'nhom4' }),
  api: fakeApi().api,
  confirm: async () => true,
  now: () => new Date('2026-12-05T08:00:00.000Z'),
  pushUrl: () => bare,
  ...over,
});

// Test gọi git thật trên đĩa: chạy riêng ~1,5 giây, nhưng khi cả bộ test chạy song song (có đo độ phủ) trên Windows có thể quá 5 giây.
const GIT_TIMEOUT = { timeout: 20_000 };

describe('pushToGithub (M5)', GIT_TIMEOUT, () => {
  it('lần đầu: khởi tạo git, quét sạch, hỏi xác nhận, tạo repo private <slug>-aipso kèm description/topics, đẩy main, ghi .aipso/github.json', async () => {
    const { api, calls } = fakeApi();
    const asked: string[] = [];
    const rec = await pushToGithub(deps({ api, confirm: async (m) => { asked.push(m); return true; } }));
    expect(asked[0]).toContain('nhom4/quan-ca-phe-aipso');
    expect(calls).toContain('POST /user/repos {"name":"quan-ca-phe-aipso","private":true,"description":"Quán Cà Phê Online – 18 chức năng. React + NestJS + PostgreSQL.","has_wiki":false,"auto_init":false}');
    expect(calls.some((c) => c.startsWith('PUT /repos/nhom4/quan-ca-phe-aipso/topics'))).toBe(true);
    expect(rec).toMatchObject({ owner: 'nhom4', name: 'quan-ca-phe-aipso', url: 'https://github.com/nhom4/quan-ca-phe-aipso', branch: 'main', pushedAt: '2026-12-05T08:00:00.000Z' });
    expect(execFileSync('git', ['--git-dir', bare, 'log', '--format=%s', 'main'], { encoding: 'utf8' })).toContain('chore: khung project AIPSO');
    const saved = JSON.parse(await readFile(join(root, 'du-an', '.aipso', 'github.json'), 'utf8'));
    expect(saved.name).toBe('quan-ca-phe-aipso');
    expect(JSON.stringify(saved)).not.toContain('tok');
    // remote không chứa token
    expect(execFileSync('git', ['remote', 'get-url', 'origin'], { cwd: khung, encoding: 'utf8' }).trim()).toBe('https://github.com/nhom4/quan-ca-phe-aipso.git');
  });

  it('lần sau: không hỏi lại, không tạo repo; commit thay đổi chưa commit rồi đẩy', async () => {
    await pushToGithub(deps());
    await writeFile(join(khung, 'b.txt'), 'mới');
    const { api, calls } = fakeApi({ 'quan-ca-phe-aipso': { private: true } });
    let asked = 0;
    await pushToGithub(deps({ api, confirm: async () => { asked++; return true; } }));
    expect(asked).toBe(0);
    expect(calls.some((c) => c.startsWith('POST'))).toBe(false);
    expect(execFileSync('git', ['--git-dir', bare, 'log', '--format=%s', 'main'], { encoding: 'utf8' })).toContain('chore: cập nhật khung AIPSO');
  });

  it('tên đã có repo khác của tài khoản: dùng <slug>-2-aipso', async () => {
    const { api } = fakeApi({ 'quan-ca-phe-aipso': { private: true } });
    expect((await pushToGithub(deps({ api }))).name).toBe('quan-ca-phe-2-aipso');
  });

  it('có bí mật: dừng trước khi gọi GitHub, báo danh sách đã che; người dùng không đồng ý: không tạo repo', async () => {
    await writeFile(join(khung, '.env'), 'X=1');
    const { api, calls } = fakeApi();
    await expect(pushToGithub(deps({ api }))).rejects.toThrow(PushError);
    await expect(pushToGithub(deps({ api }))).rejects.toThrow(/\.env/);
    expect(calls).toEqual([]);
    await rm(join(khung, '.env'));
    const r = fakeApi();
    await expect(pushToGithub(deps({ api: r.api, confirm: async () => false }))).rejects.toThrow(/Đã hủy/);
    expect(r.calls.some((c) => c.startsWith('POST'))).toBe(false);
  });

  it('GitHub trả repo không private: báo lỗi, không ghi bản ghi', async () => {
    const { api } = fakeApi();
    const wrap: GithubApi = async (m, p, b) => (m === 'GET' && p === '/repos/nhom4/quan-ca-phe-aipso' && b === undefined && (await api('GET', '/repos/nhom4/quan-ca-phe-aipso')).status === 200 ? { status: 200, json: { private: false } } : api(m, p, b));
    await expect(pushToGithub(deps({ api: wrap }))).rejects.toThrow(/không phải riêng tư/);
  });
});

describe('pushToGithub: đẩy cả nhánh module (công tắc ở M5)', GIT_TIMEOUT, () => {
  it('pushModuleBranches: đẩy thêm mọi nhánh mod/* còn trên máy; tắt thì chỉ nhánh chính', async () => {
    await pushToGithub(deps());
    execFileSync('git', ['branch', 'mod/orders'], { cwd: khung });
    await pushToGithub(deps({ api: fakeApi({ 'quan-ca-phe-aipso': { private: true } }).api }));
    expect(execFileSync('git', ['--git-dir', bare, 'branch', '--list'], { encoding: 'utf8' })).not.toContain('mod/orders');
    await pushToGithub(deps({ api: fakeApi({ 'quan-ca-phe-aipso': { private: true } }).api, pushModuleBranches: true }));
    expect(execFileSync('git', ['--git-dir', bare, 'branch', '--list'], { encoding: 'utf8' })).toContain('mod/orders');
  });
  it('tên repo tự đặt, topics, nhánh chính: dùng đúng như người dùng chọn ở khối Kho', async () => {
    const { api, calls } = fakeApi();
    const rec = await pushToGithub(deps({ api, repoName: 'cafe-moc-aipso', topics: ['react', 'cafe'] }));
    expect(rec.name).toBe('cafe-moc-aipso');
    expect(calls).toContain('PUT /repos/nhom4/cafe-moc-aipso/topics {"names":["react","cafe"]}');
    // Lần sau đổi topics: cập nhật topics trên repo đã có.
    const again = fakeApi({ 'cafe-moc-aipso': { private: true } });
    await pushToGithub(deps({ api: again.api, topics: ['nestjs'] }));
    expect(again.calls).toContain('PUT /repos/nhom4/cafe-moc-aipso/topics {"names":["nestjs"]}');
  });
  it('tên tự đặt đã có trên tài khoản: báo lỗi, không tạo repo', async () => {
    const { api, calls } = fakeApi({ 'cafe-moc-aipso': { private: true } });
    await expect(pushToGithub(deps({ api, repoName: 'cafe-moc-aipso' }))).rejects.toThrow(/đã có/);
    expect(calls.some((c) => c.startsWith('POST'))).toBe(false);
  });
  it('nhánh chính không có trên máy: báo lỗi trước khi gọi GitHub', async () => {
    const { api, calls } = fakeApi();
    await expect(pushToGithub(deps({ api, branch: 'release' }))).rejects.toBeInstanceOf(PushError);
    expect(calls).toEqual([]);
  });
});

