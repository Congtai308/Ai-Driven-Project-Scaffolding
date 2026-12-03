import * as vscode from 'vscode';
import { BUILD_SHA } from '../build.js';
import { downloadVerified, findUpdate, type GitHubApi } from './updater.js';

/** Gọi GitHub REST bằng phiên đăng nhập GitHub của editor (repo riêng tư, không cần token riêng). */
function githubApi(token: string): GitHubApi {
  return async (path, binary = false) => {
    const res = await fetch(`https://api.github.com/${path}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: binary ? 'application/octet-stream' : 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'aipso-extension',
      },
      redirect: 'follow',
    });
    if (!res.ok) return { status: res.status };
    return binary ? { status: res.status, bytes: new Uint8Array(await res.arrayBuffer()) } : { status: res.status, json: await res.json() };
  };
}

async function session(interactive: boolean): Promise<vscode.AuthenticationSession | undefined> {
  try {
    return await vscode.authentication.getSession('github', ['repo'], interactive ? { createIfNone: true } : { silent: true });
  } catch {
    return undefined;
  }
}

async function checkAndOffer(context: vscode.ExtensionContext, log: vscode.OutputChannel, interactive: boolean): Promise<void> {
  if (BUILD_SHA === 'dev') {
    if (interactive) vscode.window.showInformationMessage('AIPSO đang chạy từ mã nguồn, không cần cập nhật. Sửa mã rồi bấm Ctrl+R để nạp bản mới.');
    return;
  }
  const s = await session(interactive);
  if (!s) {
    if (interactive) vscode.window.showWarningMessage('Cần đăng nhập GitHub trong editor để kiểm bản mới của AIPSO.');
    return;
  }
  const api = githubApi(s.accessToken);
  const info = await findUpdate(api, BUILD_SHA);
  if (!info) {
    if (interactive) vscode.window.showInformationMessage(`AIPSO đang là bản mới nhất (${BUILD_SHA}).`);
    return;
  }
  const pick = await vscode.window.showInformationMessage(`Có bản AIPSO mới (${info.sha}). Cập nhật ngay?`, 'Cập nhật', 'Để sau');
  if (pick !== 'Cập nhật') return;
  await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: 'AIPSO: đang cập nhật…' }, async () => {
    const bytes = await downloadVerified(api, info);
    const dir = vscode.Uri.joinPath(context.globalStorageUri, 'updates');
    await vscode.workspace.fs.createDirectory(dir);
    const file = vscode.Uri.joinPath(dir, info.assetName);
    await vscode.workspace.fs.writeFile(file, bytes);
    await vscode.commands.executeCommand('workbench.extensions.installExtension', file);
  });
  log.appendLine(`Đã cài bản cập nhật ${info.sha}.`);
  const reload = await vscode.window.showInformationMessage(`Đã cập nhật AIPSO lên bản ${info.sha}. Tải lại cửa sổ để dùng bản mới?`, 'Tải lại');
  if (reload === 'Tải lại') await vscode.commands.executeCommand('workbench.action.reloadWindow');
}

/** Lệnh "AIPSO: Kiểm tra bản mới" và kiểm tự động khi mở editor (bật/tắt bằng aipso.update.check). */
export function registerUpdater(context: vscode.ExtensionContext, log: vscode.OutputChannel): void {
  const run = (interactive: boolean) =>
    checkAndOffer(context, log, interactive).catch((e: unknown) => {
      log.appendLine(`Kiểm bản mới lỗi: ${(e as Error).message}`);
      if (interactive) vscode.window.showErrorMessage(`AIPSO: ${(e as Error).message}`);
    });
  context.subscriptions.push(vscode.commands.registerCommand('aipso.checkUpdate', () => run(true)));
  const auto = vscode.workspace.getConfiguration('aipso').get<boolean>('update.check', true);
  if (auto && context.extensionMode !== vscode.ExtensionMode.Development) {
    const t = setTimeout(() => void run(false), 15_000);
    context.subscriptions.push({ dispose: () => clearTimeout(t) });
  }
}
