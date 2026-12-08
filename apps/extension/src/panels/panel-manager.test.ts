import { beforeEach, describe, expect, it, vi } from 'vitest';

type FakePanel = {
  title: string;
  key: string;
  posted: unknown[];
  receive?: (raw: unknown) => void;
  revealed: number;
};
const created: FakePanel[] = [];

vi.mock('vscode', () => {
  const Uri = { joinPath: (...p: unknown[]) => ({ path: p.join('/'), toString: () => p.join('/') }) };
  return {
    Uri,
    ViewColumn: { Active: -1 },
    window: {
      createWebviewPanel: (viewType: string, title: string) => {
        const fake: FakePanel = { title, key: viewType, posted: [], revealed: 0 };
        created.push(fake);
        const panel = {
          get title() { return fake.title; },
          set title(t: string) { fake.title = t; },
          iconPath: undefined as unknown,
          reveal: () => { fake.revealed++; },
          dispose: () => {},
          onDidDispose: () => ({ dispose() {} }),
          webview: {
            cspSource: 'vscode-webview://x',
            html: '',
            asWebviewUri: (u: unknown) => u,
            postMessage: async (m: unknown) => { fake.posted.push(m); return true; },
            onDidReceiveMessage: (fn: (raw: unknown) => void) => { fake.receive = fn; return { dispose() {} }; },
          },
        };
        return panel;
      },
    },
  };
});

const { PanelManager } = await import('./panel-manager.js');

describe('PanelManager', () => {
  beforeEach(() => { created.length = 0; });

  const make = () => {
    const ctx = { extensionUri: { path: 'ext' }, subscriptions: [] } as never;
    const received: Array<[unknown, string]> = [];
    const pm = new PanelManager(ctx, (raw, screen, reply) => {
      received.push([raw, screen]);
      reply({ type: 'state', screen: screen as never, project: null, env: null });
    }, (screen) => ({ type: 'state', screen, project: null, env: null }));
    return { pm, received };
  };

  it('tab chính dùng chung, M3 mở tab riêng, không mở trùng', () => {
    const { pm } = make();
    pm.open('M0');
    pm.open('M6');
    pm.open('M3');
    pm.open('M3');
    expect(created.map((p) => p.key)).toEqual(['aipso.main', 'aipso.M3']);
    expect(created[0]!.title).toBe('AIPSO: Story');
    expect(created[1]!.revealed).toBe(1);
  });

  it('chuyển màn trong tab đã mở (M0 → M1): gọi lấy dữ liệu màn mới và trả về đúng tab (trước đây M1 kẹt "Đang chuẩn bị form…")', () => {
    const ctx = { extensionUri: { path: 'ext' }, subscriptions: [] } as never;
    const shown: string[] = [];
    const pm = new PanelManager(ctx, () => {}, (screen) => ({ type: 'state', screen, project: null, env: null }), (screen, reply) => {
      shown.push(screen);
      reply({ type: 'error', message: `dữ liệu ${screen}` });
    });
    pm.open('M0');
    expect(shown).toEqual([]); // tab mới: webview gửi "ready" rồi mới lấy dữ liệu
    pm.open('M1');
    expect(shown).toEqual(['M1']);
    expect(created[0]!.posted).toContainEqual({ type: 'error', message: 'dữ liệu M1' });
  });

  it('trả lời thông điệp chỉ gửi về đúng tab đã hỏi', () => {
    const { pm, received } = make();
    pm.open('M0');
    pm.open('M3');
    created[0]!.posted.length = 0;
    created[1]!.posted.length = 0;
    created[0]!.receive!({ type: 'ready' });
    expect(received).toEqual([[{ type: 'ready' }, 'M0']]);
    expect(created[0]!.posted).toHaveLength(1);
    expect(created[1]!.posted).toHaveLength(0);
  });
});
