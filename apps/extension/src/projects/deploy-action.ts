/** Ba nút Deploy ở M4 (S2-145): chạy bản thật trên máy, mở link công khai tạm, dừng. Giao diện được tiêm vào để test. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import { deployWeb, publicLink, stopDeploy, type Shell } from '@aipco/core/team';

export type DeployAction = 'deploy' | 'deployPublic' | 'deployStop';

export interface DeployUi {
  shell: Shell;
  /** Đội Agent đang chạy cho dự án này (mã web đang thay đổi). */
  busy: () => boolean;
  confirm: (text: string, action: string) => Promise<boolean>;
  progress: <T>(title: string, run: (report: (note: string) => void, signal: AbortSignal) => Promise<T>) => Promise<T>;
  /** Báo xong; có địa chỉ thì kèm nút Mở và Sao chép. */
  done: (text: string, url?: string) => void;
  warn: (text: string) => void;
  error: (text: string) => void;
  lan: () => string | null;
  /** Trạng thái đổi: vẽ lại màn M4. */
  changed: () => void;
}

export interface DeployView {
  state: 'off' | 'busy' | 'on';
  step?: string;
  url?: string;
  lan?: string;
  public?: string;
  /** Không có link nhưng đã từng deploy: container hoặc đường hầm có thể còn chạy. */
  canStop?: boolean;
}

/** Địa chỉ của máy trong mạng nội bộ, để máy cùng Wi-Fi mở được; bỏ card ảo của Docker, WSL, máy ảo. */
export function lanAddress(nets: ReturnType<typeof networkInterfaces>): string | null {
  const all = Object.entries(nets)
    .filter(([name]) => !/vethernet|wsl|docker|virtual|vmware|loopback/i.test(name))
    .flatMap(([, list]) => list ?? [])
    .filter((n) => n.family === 'IPv4' && !n.internal)
    .map((n) => n.address);
  return all.find((a) => a.startsWith('192.168.')) ?? all.find((a) => a.startsWith('10.')) ?? all[0] ?? null;
}

const PUBLIC_WARNING =
  'Deploy online (mở link công khai)? Ai có link đều vào được web, đăng nhập được bằng tài khoản quản trị mẫu và có thể giả đăng nhập bằng khóa mẫu. Đừng để dữ liệu thật, xem xong bấm "Dừng deploy". Lần đầu Docker tải thêm cloudflare/cloudflared (vài chục MB).';

/** stopped: người dùng đã bấm Dừng, không còn gì để tắt. */
type Saved = Pick<DeployView, 'url' | 'lan' | 'public'> & { stopped?: boolean };
const statusFile = (dir: string) => join(dir, '.aipso', 'deploy', 'status.json');
function read(dir: string): Saved | null {
  try {
    return JSON.parse(readFileSync(statusFile(dir), 'utf8')) as Saved;
  } catch {
    return null;
  }
}
function save(dir: string, s: Saved): void {
  mkdirSync(join(dir, '.aipso', 'deploy'), { recursive: true });
  writeFileSync(statusFile(dir), JSON.stringify(s, null, 2), 'utf8');
}

/** Một lần một việc: hai lệnh docker compose cùng lúc trên một dự án giẫm nhau. */
const jobs = new Map<string, { abort: AbortController; step: string }>();

const healthy = async (url: string) => (await fetch(url, { signal: AbortSignal.timeout(1500) }).catch(() => null))?.status === 200;

/** Cái M4 hiển thị. Web không còn trả lời (tắt máy, tắt Docker) thì coi như chưa deploy, không đưa link chết ra. */
export async function deployView(dir: string, probe: (url: string) => Promise<boolean> = healthy): Promise<DeployView> {
  const job = jobs.get(dir);
  if (job) return { state: 'busy', step: job.step };
  const saved = read(dir);
  if (saved?.stopped) return { state: 'off' };
  if (saved?.url && (await probe(`${saved.url}/api/health`))) return { state: 'on', ...saved };
  return existsSync(join(dir, '.aipso', 'deploy', 'docker-compose.yml')) ? { state: 'off', canStop: true } : { state: 'off' };
}

export const cancelDeploy = (dir: string): void => jobs.get(dir)?.abort.abort();

export async function runDeployAction(action: DeployAction, dir: string, khung: string, ui: DeployUi): Promise<void> {
  if (jobs.has(dir)) return ui.warn('AIPSO: đang deploy dự án này, chờ xong.');
  if (action !== 'deployStop' && ui.busy()) return ui.warn('AIPSO: đội Agent đang chạy. Chờ xong rồi Deploy.');
  const job = { abort: new AbortController(), step: 'chuẩn bị' };
  jobs.set(dir, job);
  try {
    if (action === 'deployPublic' && !(await ui.confirm(PUBLIC_WARNING, 'Deploy online'))) return;
    ui.changed();
    if (action === 'deployStop') {
      job.step = 'đang dừng';
      const stopped = await ui.progress('AIPSO: dừng deploy', (_, signal) => stopDeploy({ dir, khung, shell: ui.shell, signal }));
      save(dir, { stopped: true });
      return ui.done(stopped ? 'AIPSO: đã dừng bản deploy (dữ liệu vẫn giữ).' : 'AIPSO: Chưa có bản deploy nào đang chạy.');
    }
    const old = read(dir);
    // Bỏ dấu đã dừng ngay từ đầu: hỏng hay hủy giữa chừng thì container vẫn có thể chạy, phải còn nút Dừng.
    if (old?.stopped) save(dir, {});
    await ui.progress('AIPSO: Deploy', async (report, outer) => {
      const progress = (note: string) => {
        job.step = note;
        report(note);
        ui.changed();
      };
      const o = { dir, khung, shell: ui.shell, progress, signal: AbortSignal.any([outer, job.abort.signal]) };
      const { url, port } = await deployWeb(o);
      const ip = ui.lan();
      // Đường hầm đang mở vẫn trỏ vào web vừa dựng lại nên link online cũ còn dùng được.
      const now: Saved = { url, ...(ip ? { lan: `http://${ip}:${port}` } : {}), ...(old?.public ? { public: old.public } : {}) };
      save(dir, now);
      if (action === 'deploy') return ui.done(`AIPSO: web đã chạy ở ${url}${ip ? `, máy cùng mạng mở ${now.lan}` : ''}. Dữ liệu là dữ liệu mẫu, không phải dữ liệu lúc build.`, url);
      const link = await publicLink(o);
      save(dir, { ...now, public: link });
      ui.done(`AIPSO: link công khai ${link} (mất khi dừng deploy hoặc tắt máy).`, link);
    });
  } catch (e) {
    if (job.abort.signal.aborted) ui.warn('AIPSO: đã hủy deploy.');
    else ui.error(`AIPSO: ${(e as Error).message}`);
  } finally {
    jobs.delete(dir);
    ui.changed();
  }
}
