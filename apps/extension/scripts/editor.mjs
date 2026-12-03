// Chọn editor để chạy AIPSO từ mã nguồn.
// Thứ tự: cờ --vscode/--antigravity > biến AIPSO_EDITOR_EXE > editor đang mở terminal này > VS Code > Antigravity.
// Sản phẩm chỉ chạy trên Windows: luôn ghép đường dẫn kiểu Windows (kể cả khi test trên CI Linux).
import { win32 } from 'node:path';

const { join } = win32;

function candidates(env) {
  const local = env.LOCALAPPDATA ?? '';
  const pf = env.ProgramFiles ?? 'C:\\Program Files';
  return {
    vscode: { name: 'VS Code', paths: [join(local, 'Programs', 'Microsoft VS Code', 'Code.exe'), join(pf, 'Microsoft VS Code', 'Code.exe')] },
    antigravity: {
      name: 'Antigravity',
      paths: [join(local, 'Programs', 'Antigravity IDE', '_', 'Antigravity IDE.exe'), join(local, 'Programs', 'Antigravity', 'Antigravity.exe'), join(pf, 'Antigravity', 'Antigravity.exe')],
    },
  };
}

const kindOf = (exe) => (/antigravity/i.test(exe) ? 'Antigravity' : 'VS Code');

/**
 * @param {string[]} argv tham số dòng lệnh
 * @param {Record<string, string | undefined>} env biến môi trường
 * @param {(p: string) => boolean} exists kiểm file có tồn tại
 * @returns {{ name: string, exe: string } | null}
 */
export function chooseEditor(argv, env, exists) {
  const all = candidates(env);
  const first = (e) => {
    const exe = e.paths.find(exists);
    return exe ? { name: e.name, exe } : null;
  };
  if (argv.includes('--antigravity')) return first(all.antigravity);
  if (argv.includes('--vscode')) return first(all.vscode);
  if (env.AIPSO_EDITOR_EXE) return { name: kindOf(env.AIPSO_EDITOR_EXE), exe: env.AIPSO_EDITOR_EXE };
  // Terminal tích hợp của VS Code và các bản dựa trên VS Code đặt biến này trỏ tới file chạy của chính editor.
  const host = env.VSCODE_GIT_ASKPASS_NODE;
  if (host && /\.exe$/i.test(host) && !/node\.exe$/i.test(host) && exists(host)) return { name: kindOf(host), exe: host };
  return first(all.vscode) ?? first(all.antigravity);
}
