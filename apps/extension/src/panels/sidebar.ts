import * as vscode from 'vscode';
import type { ToWebview } from '@aipco/contracts';
import { webviewHtml } from './panel-manager.js';

/** Khung bên điều hướng trên thanh hoạt động; bấm mục menu thì webview gửi `navigate`. */
export class SidebarProvider implements vscode.WebviewViewProvider {
  static readonly viewType = 'aipso.sidebar';

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly onMessage: (raw: unknown, reply: (msg: ToWebview) => void) => void,
  ) {}

  resolveWebviewView(view: vscode.WebviewView): void {
    view.webview.options = { enableScripts: true, localResourceRoots: [vscode.Uri.joinPath(this.extensionUri, 'dist'), vscode.Uri.joinPath(this.extensionUri, 'media')] };
    view.webview.html = webviewHtml(view.webview, this.extensionUri, 'sidebar');
    view.webview.onDidReceiveMessage((raw) => this.onMessage(raw, (msg) => void view.webview.postMessage(msg)));
  }
}
