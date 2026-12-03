import { fork } from 'node:child_process';
import { statfs } from 'node:fs/promises';
import { join } from 'node:path';
import { freemem, homedir, totalmem } from 'node:os';
import * as vscode from 'vscode';
import type { AiProbe, EnvReport, ScreenId, ToWebview } from '@aipco/contracts';
import { defaultExec, runDoctor, type SysInfo } from './env/doctor.js';
import { PanelManager } from './panels/panel-manager.js';
import { routeMessage } from './panels/router.js';
import { SidebarProvider } from './panels/sidebar.js';
import { RunnerHost } from './runner/host.js';
import { readAiConfig } from './ai-config.js';
import { registerUpdater } from './update/vscode-updater.js';

const GB = 1024 ** 3;
const round1 = (n: number) => Math.round(n * 10) / 10;

async function sysInfo(secrets: vscode.SecretStorage): Promise<SysInfo> {
  const dir = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? homedir();
  const freeDiskGB = await statfs(dir).then((s) => round1((s.bavail * s.bsize) / GB), () => 0);
  const githubSignedIn = await Promise.resolve(vscode.authentication.getSession('github', ['repo'], { silent: true })).then((s) => !!s, () => false);
  const aiMode = vscode.workspace.getConfiguration('aipso').get<string>('ai.mode') === 'apiKey' ? 'apiKey' : 'subscription';
  const apiKeySet = !!(await secrets.get('aipso.anthropicApiKey'));
  return { totalMemGB: round1(totalmem() / GB), freeMemGB: round1(freemem() / GB), freeDiskGB, editorVersion: vscode.version, editorName: vscode.env.appName, githubSignedIn, aiMode, apiKeySet };
}

export function activate(context: vscode.ExtensionContext): void {
  const log = vscode.window.createOutputChannel('AIPSO');
  let env: EnvReport | null = null;
  let current: ScreenId = 'M0';

  const stateFor = (screen: ScreenId): ToWebview => ({ type: 'state', screen, project: null, env });
  const handle = (raw: unknown, screen: ScreenId, reply: (msg: ToWebview) => void) =>
    routeMessage(raw, {
      isTrusted: () => vscode.workspace.isTrusted,
      open: (s) => open(s),
      openExternal: (url) => void vscode.env.openExternal(vscode.Uri.parse(url)),
      recheck: () => checkEnv(),
      sendState: () => {
        reply(stateFor(screen));
        reply({ type: 'run.snapshot', snapshot: runner.snapshot });
        void postAi(reply);
      },
      postError: (message) => reply({ type: 'error', message }),
      log: (m) => log.appendLine(m),
      runDemo: () => runDemo(),
      pauseRun: () => runner.pause(),
      resumeRun: () => runDemo(),
      testAi: () => testAi(),
    }).catch((e: unknown) => log.appendLine(`Lỗi xử lý thông điệp: ${(e as Error).message}`));

  const panels = new PanelManager(context, handle, stateFor);
  // Đội Agent chạy ở tiến trình con (dist/runner.cjs) để editor không bị đơ.
  const runner = new RunnerHost({
    fork: (script) => fork(script, [], { silent: true }),
    script: context.asAbsolutePath(join('dist', 'runner.cjs')),
    post: (snapshot) => panels.post({ type: 'run.snapshot', snapshot }),
    log: (m) => log.appendLine(m),
    notify: (m) => void vscode.window.showWarningMessage(m),
  });
  // Chạy thử bằng Agent giả: dự án nằm trong globalStorage, không ghi vào workspace. Chạy tiếp cũng là lệnh này (checkpoint bỏ qua phần đã đạt).
  const runDemo = () => {
    if (!vscode.workspace.isTrusted) {
      void vscode.window.showWarningMessage('AIPSO: cần tin cậy thư mục (Workspace Trust) để chạy đội Agent.');
      return;
    }
    open('M3');
    const keepRuns = vscode.workspace.getConfiguration('aipso').get<number>('backup.maxRuns') ?? 20;
    runner.start({ type: 'start', projectDir: join(context.globalStorageUri.fsPath, 'demo-project'), untilStep: 'scaffold', demo: true, keepRuns: Math.max(1, Math.floor(keepRuns)) });
  };
  /** Lần thử kết nối AI gần nhất, hiện trên M9. */
  let aiProbe: AiProbe | null = null;
  const readAi = async () => {
    const cfg = vscode.workspace.getConfiguration('aipso');
    const reader = {
      get: <T>(key: string) => cfg.get<T>(key),
      isSet: (key: string) => {
        const i = cfg.inspect(key);
        return i?.globalValue !== undefined || i?.workspaceValue !== undefined || i?.workspaceFolderValue !== undefined;
      },
    };
    // Key chỉ đi vào cấu hình chạy ở chế độ apiKey (readAiConfig lo việc này); ở đây đọc để M9 báo đã lưu hay chưa.
    const key = await context.secrets.get('aipso.anthropicApiKey');
    return readAiConfig(reader, key, join(context.globalStorageUri.fsPath, 'llm-cache'));
  };
  /** Gửi khối "AI và model" cho M9 (UC-02 bước 5). */
  const postAi = async (send: (m: ToWebview) => void = (m) => panels.post(m)) => {
    const r = await readAi();
    send({ type: 'ai.status', status: { ...r.status, probe: aiProbe } });
    return r;
  };
  /** Cấu hình AI để chạy; còn lỗi thì báo và trả undefined (không cho chạy, FR-26). */
  const aiConfig = async () => {
    const r = await postAi();
    for (const w of r.warnings) log.appendLine(`Cảnh báo model: ${w}`);
    if (r.errors.length) {
      void vscode.window.showErrorMessage(`AIPSO: ${r.errors.join(' ')}`);
      return undefined;
    }
    return r.ai;
  };
  const testAi = async () => {
    const ai = await aiConfig();
    if (!ai) return;
    aiProbe = { state: 'running', model: ai.models.extract };
    await postAi();
    const res = await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: `AIPSO: đang thử kết nối AI bằng ${ai.models.extract}…` },
      () => runner.probe({ type: 'probe', ai }),
    );
    const at = new Date().toISOString();
    if (res.type === 'error') {
      aiProbe = { state: 'error', message: res.message, at };
      await postAi();
      void vscode.window.showErrorMessage(`AIPSO: chưa kết nối được AI. ${res.message}`);
      return;
    }
    const { type: _t, ...ok } = res;
    aiProbe = { state: 'ok', ...ok, at };
    await postAi();
    const src = res.provider === 'anthropic' ? 'API key' : 'gói Claude trên máy';
    void vscode.window.showInformationMessage(
      `AIPSO: kết nối AI được (${src}, ${res.model}). Trả lời "${res.reply}" sau ${(res.durationMs / 1000).toFixed(1)} giây, ${res.tokensIn} token vào, ${res.tokensOut} token ra.`,
    );
  };
  registerUpdater(context, log);
  const open = (screen: ScreenId) => {
    current = screen;
    panels.open(screen);
  };
  const checkEnv = async () => {
    env = await runDoctor(defaultExec, await sysInfo(context.secrets));
    panels.post({ type: 'env.report', report: env });
    await postAi();
  };

  context.subscriptions.push(
    log,
    panels,
    vscode.window.registerWebviewViewProvider(SidebarProvider.viewType, new SidebarProvider(context.extensionUri, (raw, reply) => handle(raw, current, reply))),
    vscode.commands.registerCommand('aipso.newProject', () => open('M1')),
    vscode.commands.registerCommand('aipso.openProjects', () => open('M0')),
    vscode.commands.registerCommand('aipso.openAgents', () => open('M3')),
    vscode.commands.registerCommand('aipso.openDashboard', () => open('M8')),
    vscode.commands.registerCommand('aipso.runDemo', () => runDemo()),
    vscode.commands.registerCommand('aipso.testAi', () => testAi()),
    vscode.commands.registerCommand('aipso.checkEnv', async () => {
      open('M9');
      await checkEnv();
    }),
    vscode.commands.registerCommand('aipso.setApiKey', async () => {
      const key = await vscode.window.showInputBox({
        title: 'AIPSO: Đặt API key',
        prompt: 'Dán API key Anthropic. Key được lưu trong SecretStorage của editor, không ghi vào dự án.',
        password: true,
        ignoreFocusOut: true,
      });
      if (!key) return;
      await context.secrets.store('aipso.anthropicApiKey', key.trim());
      vscode.window.showInformationMessage('AIPSO: đã lưu API key.');
    }),
  );
}

export function deactivate(): void {}
