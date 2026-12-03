import { describe, expect, it } from 'vitest';
import { ScreenId } from '@aipco/contracts';
import { placementOf } from './placement.js';
import { renderHtml } from './html.js';
import { routeMessage, type RouteDeps } from './router.js';

describe('placementOf', () => {
  it('M3 và M8 mở tab riêng', () => {
    expect(placementOf('M3').panelKey).toBe('M3');
    expect(placementOf('M8').panelKey).toBe('M8');
  });
  it('các màn còn lại dùng chung tab chính', () => {
    for (const s of ScreenId.options.filter((x) => x !== 'M3' && x !== 'M8')) expect(placementOf(s).panelKey).toBe('main');
  });
  it('tiêu đề tab có tiền tố AIPSO', () => {
    expect(placementOf('M1').title).toBe('AIPSO: Dự án mới');
    expect(placementOf('M11').title).toBe('AIPSO: Duyệt giao diện');
  });
});

describe('renderHtml', () => {
  const html = renderHtml({ cspSource: 'vscode-webview://abc', nonce: 'N0nce', scriptUri: 'vscode-webview://abc/webview.js', styleUri: 'vscode-webview://abc/webview.css', screen: 'M9' });
  it('CSP chặt, script chỉ chạy theo nonce', () => {
    expect(html).toContain("default-src 'none'");
    expect(html).toContain("script-src 'nonce-N0nce'");
    expect(html).toContain('<script nonce="N0nce" src="vscode-webview://abc/webview.js">');
  });
  it('không tải gì từ mạng', () => {
    expect(html).not.toMatch(/https?:\/\//);
  });
  it('ghi màn hiện tại vào body', () => {
    expect(html).toContain('data-screen="M9"');
  });
});

function deps(trusted = true) {
  const calls: string[] = [];
  const d: RouteDeps = {
    isTrusted: () => trusted,
    open: (s) => { calls.push(`open:${s}`); },
    openExternal: (u) => { calls.push(`ext:${u}`); },
    recheck: () => { calls.push('recheck'); },
    sendState: () => { calls.push('state'); },
    postError: (m) => { calls.push(`error:${m}`); },
    log: (m) => { calls.push(`log:${m}`); },
    runDemo: () => { calls.push('runDemo'); },
    pauseRun: () => { calls.push('pauseRun'); },
    resumeRun: () => { calls.push('resumeRun'); },
    testAi: () => { calls.push('testAi'); },
  };
  return { d, calls };
}

describe('routeMessage', () => {
  it('thông điệp sai kiểu thì ghi log và bỏ qua, không ném lỗi', async () => {
    const { d, calls } = deps();
    await expect(routeMessage({ type: 'navigate', screen: 'M99' }, d)).resolves.toBeUndefined();
    await routeMessage('rác', d);
    expect(calls.every((c) => c.startsWith('log:'))).toBe(true);
    expect(calls).toHaveLength(2);
  });
  it('navigate mở đúng màn', async () => {
    const { d, calls } = deps();
    await routeMessage({ type: 'navigate', screen: 'M6' }, d);
    expect(calls).toEqual(['open:M6']);
  });
  it('mở M9 thì chạy kiểm tra môi trường', async () => {
    const { d, calls } = deps();
    await routeMessage({ type: 'navigate', screen: 'M9' }, d);
    expect(calls).toEqual(['open:M9', 'recheck']);
  });
  it('chỉ mở website localhost', async () => {
    const { d, calls } = deps();
    await routeMessage({ type: 'openExternal', url: 'http://localhost:3000' }, d);
    await routeMessage({ type: 'openExternal', url: 'https://evil.example' }, d);
    expect(calls[0]).toBe('ext:http://localhost:3000');
    expect(calls[1]).toMatch(/^log:/);
  });
  it('thư mục chưa tin cậy thì chặn chạy tiếp', async () => {
    const { d, calls } = deps(false);
    await routeMessage({ type: 'run.resume' }, d);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatch(/^error:.*Workspace Trust/);
  });
  it('run.demo khi chưa tin cậy → báo lỗi, không chạy', async () => {
    const { d, calls } = deps(false);
    await routeMessage({ type: 'run.demo' }, d);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatch(/^error:.*Workspace Trust/);
  });
  it('đã tin cậy: run.demo, run.pause, run.resume gọi bộ chạy', async () => {
    const { d, calls } = deps(true);
    await routeMessage({ type: 'run.demo' }, d);
    await routeMessage({ type: 'run.pause' }, d);
    await routeMessage({ type: 'run.resume' }, d);
    expect(calls).toEqual(['runDemo', 'pauseRun', 'resumeRun']);
  });
  it('ai.probe (nút Thử kết nối AI trên M9) gọi thử kết nối, không cần Workspace Trust', async () => {
    const { d, calls } = deps(false);
    await routeMessage({ type: 'ai.probe' }, d);
    expect(calls).toEqual(['testAi']);
  });
  it('ready gửi trạng thái, env.recheck chạy kiểm tra lại', async () => {
    const { d, calls } = deps();
    await routeMessage({ type: 'ready' }, d);
    await routeMessage({ type: 'env.recheck' }, d);
    expect(calls).toEqual(['state', 'recheck']);
  });
});
