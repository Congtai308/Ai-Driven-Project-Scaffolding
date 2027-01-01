/** Ba nút Deploy ở M4 (S2-145): chạy bản thật trên máy, mở link công khai tạm, dừng. Giao diện được tiêm vào để test. */
import type { networkInterfaces } from 'node:os';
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

/** Một lần một việc: hai lệnh docker compose cùng lúc trên một dự án giẫm nhau. */
const running = new Set<string>();

export async function runDeployAction(action: DeployAction, dir: string, khung: string, ui: DeployUi): Promise<void> {
  if (running.has(dir)) return ui.warn('AIPSO: đang deploy dự án này, chờ xong.');
  if (action !== 'deployStop' && ui.busy()) return ui.warn('AIPSO: đội Agent đang chạy. Chờ xong rồi Deploy.');
  running.add(dir);
  try {
    if (action === 'deployPublic' && !(await ui.confirm(PUBLIC_WARNING, 'Deploy online'))) return;
    if (action === 'deployStop') {
      const stopped = await ui.progress('AIPSO: dừng deploy', (_, signal) => stopDeploy({ dir, khung, shell: ui.shell, signal }));
      return ui.done(stopped ? 'AIPSO: đã dừng bản deploy (dữ liệu vẫn giữ).' : 'AIPSO: Chưa có bản deploy nào đang chạy.');
    }
    await ui.progress('AIPSO: Deploy', async (progress, signal) => {
      const o = { dir, khung, shell: ui.shell, progress, signal };
      const { url, port } = await deployWeb(o);
      if (action === 'deploy') {
        const ip = ui.lan();
        ui.done(`AIPSO: web đã chạy ở ${url}${ip ? `, máy cùng mạng mở http://${ip}:${port}` : ''}. Dữ liệu là dữ liệu mẫu mới nạp, không phải dữ liệu lúc build.`, url);
        return;
      }
      const link = await publicLink(o);
      ui.done(`AIPSO: link công khai ${link} (mất khi dừng deploy hoặc tắt máy).`, link);
    });
  } catch (e) {
    ui.error(`AIPSO: ${(e as Error).message}`);
  } finally {
    running.delete(dir);
  }
}
