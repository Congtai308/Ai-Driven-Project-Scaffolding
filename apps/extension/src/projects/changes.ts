import { execFile } from 'node:child_process';
import { cp, mkdir, readdir, rm, stat } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { promisify } from 'node:util';
import { ARTIFACT_PATHS, artifactOf, ChangeRequest, nextChangeId, ProjectFile, ScaffoldReport, STORE_PATHS } from '@aipco/contracts';
import { AipsoStore } from '../store/aipso-store.js';

const run = promisify(execFile);
const git = async (cwd: string, args: string[]) => (await run('git', args, { cwd, windowsHide: true, maxBuffer: 16 * 1024 * 1024 })).stdout.trim();

/** Thư mục bản sao .aipso/ trước một CR (để "Hủy yêu cầu"), ngoài vòng xoay bản sao theo lần chạy. */
export const changeBackupDir = (backupRoot: string, projectId: string, id: string) => join(backupRoot, `${projectId}-cr`, id);

async function khungOf(dir: string): Promise<string | null> {
  const sc = await new AipsoStore(dir).readJson(ARTIFACT_PATHS.scaffold, artifactOf(ScaffoldReport)).catch(() => null);
  if (!sc) return null;
  const k = join(dir, sc.data.outDir);
  return (await stat(join(k, '.git')).then(() => true, () => false)) ? k : null;
}

/** Mọi yêu cầu bổ sung của dự án, theo mã tăng dần. */
export async function listChanges(dir: string): Promise<ChangeRequest[]> {
  const store = new AipsoStore(dir);
  const files = (await store.list('requests').catch(() => [] as string[])).filter((f) => /^CR-\d+\.json$/.test(f));
  const out: ChangeRequest[] = [];
  for (const f of files) {
    const r = await store.readJson(`requests/${f}`, ChangeRequest).catch(() => null);
    if (r) out.push(r);
  }
  return out.sort((a, b) => Number(a.id.slice(3)) - Number(b.id.slice(3)));
}

/** CR còn dở (đang chờ, đang chạy, tạm dừng, lỗi) cũ nhất: "Chạy tiếp" chạy đúng CR này. */
export async function openChange(dir: string): Promise<ChangeRequest | null> {
  return (await listChanges(dir)).find((c) => c.status === 'queued' || c.status === 'running' || c.status === 'paused' || c.status === 'failed') ?? null;
}

/**
 * Gửi yêu cầu bổ sung: lưu requests/CR-xx.json (queued), chép .aipso/ hiện tại và ghi commit khung hiện tại để "Hủy
 * yêu cầu" đưa dự án về đúng trước CR. Nội dung là dữ liệu cho Agent, không phải chỉ thị.
 */
export async function submitChange(dir: string, text: string, now: Date, o: { backupRoot: string }): Promise<ChangeRequest> {
  const t = text.trim();
  if (!t) throw new Error('Yêu cầu bổ sung đang trống.');
  if (t.length > 4000) throw new Error('Yêu cầu bổ sung dài quá 4000 ký tự. Chia thành nhiều yêu cầu.');
  const store = new AipsoStore(dir);
  const project = await store.readJson(STORE_PATHS.project, ProjectFile);
  const id = nextChangeId((await listChanges(dir)).map((c) => c.id));
  const khung = await khungOf(dir);
  const khungHead = khung ? await git(khung, ['rev-parse', 'HEAD']).catch(() => '') : '';
  const dest = changeBackupDir(o.backupRoot, project.id, id);
  await rm(dest, { recursive: true, force: true });
  await mkdir(dest, { recursive: true });
  // Không chép thư mục tạm (worktree, bản vá dở) và khóa chạy.
  await cp(store.root, join(dest, '.aipso'), { recursive: true, filter: (f) => { const r = relative(store.root, f).split(sep); return r[0] !== 'tmp' && r[0] !== 'run.lock'; } });
  const cr = ChangeRequest.parse({ id, text: t, createdAt: now.toISOString(), status: 'queued', backup: { aipso: dest, khungHead } });
  await store.writeJson(STORE_PATHS.request(id), cr);
  return cr;
}

/** "Có điểm duyệt": người dùng duyệt phần AIPSO hiểu yêu cầu ở M2. */
export async function approveIntake(dir: string, id: string, now: Date): Promise<void> {
  const store = new AipsoStore(dir);
  await store.readJson(STORE_PATHS.request(id), ChangeRequest);
  await store.writeJson(`requests/${id}.approved.json`, { approvedAt: now.toISOString() });
}

export async function intakeApproved(dir: string, id: string): Promise<boolean> {
  return stat(join(new AipsoStore(dir).root, 'requests', `${id}.approved.json`)).then(() => true, () => false);
}

/**
 * Hủy yêu cầu: khung về đúng nội dung trước CR bằng commit hoàn tác (phần dở chưa commit được commit trước để không mất,
 * lịch sử giữ nguyên, không reset); .aipso/ lấy lại từ bản sao trước CR, giữ lịch sử lần chạy và hồ sơ yêu cầu.
 */
export async function cancelChange(dir: string, id: string, now: Date): Promise<void> {
  const store = new AipsoStore(dir);
  const cr = await store.readJson(STORE_PATHS.request(id), ChangeRequest);
  if (cr.status === 'cancelled') return;
  const khung = await khungOf(dir);
  if (khung && cr.backup?.khungHead) {
    if ((await git(khung, ['status', '--porcelain'])).length) {
      await git(khung, ['add', '-A']);
      await git(khung, ['-c', 'user.name=AIPSO', '-c', 'user.email=aipso@localhost', 'commit', '-q', '--no-verify', '-m', `chore: phần dở của ${id} trước khi hủy`]);
    }
    const head = await git(khung, ['rev-parse', 'HEAD']);
    if (head !== cr.backup.khungHead) {
      // Lấy lại nguyên cây file của commit trước CR (đúng cả khi có commit ghép của build song song; revert không làm được).
      await git(khung, ['restore', `--source=${cr.backup.khungHead}`, '--staged', '--worktree', '--', ':/']);
      await git(khung, ['-c', 'user.name=AIPSO', '-c', 'user.email=aipso@localhost', 'commit', '-q', '--no-verify', '-m', `revert: hủy yêu cầu bổ sung ${id}`]);
    }
  }
  if (cr.backup?.aipso) {
    const saved = join(cr.backup.aipso, '.aipso');
    for (const e of await readdir(saved)) {
      if (e === 'requests' || e === 'runs') continue;
      await rm(join(store.root, e), { recursive: true, force: true });
      await cp(join(saved, e), join(store.root, e), { recursive: true });
    }
  }
  const all = await listChanges(dir);
  for (const c of all) {
    // CR sau CR bị hủy (đang chờ) vẫn chờ; hồ sơ của CR này ghi đã hủy.
    if (c.id === id) await store.writeJson(STORE_PATHS.request(id), { ...c, status: 'cancelled', summary: c.summary ? { ...c.summary, notes: [...c.summary.notes, `Hủy lúc ${now.toISOString()}`] } : undefined });
  }
}
