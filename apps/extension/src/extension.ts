import * as vscode from 'vscode';

const COMMANDS: ReadonlyArray<[string, string]> = [
  ['aipso.newProject', 'Dự án mới'],
  ['aipso.openProjects', 'Tất cả dự án'],
  ['aipso.openAgents', 'Đội Agent'],
  ['aipso.openDashboard', 'Dashboard'],
  ['aipso.checkEnv', 'Kiểm tra môi trường'],
];

export function activate(context: vscode.ExtensionContext): void {
  for (const [id, name] of COMMANDS) {
    context.subscriptions.push(
      vscode.commands.registerCommand(id, () => vscode.window.showInformationMessage(`AIPSO: ${name} – đang làm`)),
    );
  }

  context.subscriptions.push(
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
