import { parseToExtension, type ScreenId } from '@aipco/contracts';
import { assertTrusted } from '../guards.js';

export type RouteDeps = {
  isTrusted: () => boolean;
  open: (screen: ScreenId) => void;
  openExternal: (url: string) => void;
  recheck: () => void | Promise<void>;
  sendState: () => void;
  postError: (message: string) => void;
  log: (message: string) => void;
  runDemo: () => void;
  pauseRun: () => void;
  resumeRun: () => void;
  /** Thử kết nối AI: gọi AI 1 lượt ngắn trong thư mục tạm, không đụng workspace nên không cần Workspace Trust. */
  testAi: () => void | Promise<void>;
};

/** Xử lý thông điệp từ webview. Sai kiểu thì ghi log và bỏ qua, không ném lỗi. */
export async function routeMessage(raw: unknown, d: RouteDeps): Promise<void> {
  const msg = parseToExtension(raw);
  if (!msg) {
    d.log(`Bỏ qua thông điệp không hợp lệ từ webview: ${JSON.stringify(raw)?.slice(0, 200)}`);
    return;
  }
  switch (msg.type) {
    case 'ready':
      d.sendState();
      return;
    case 'navigate':
      d.open(msg.screen);
      // Mở màn Kiểm tra môi trường thì kiểm ngay, kể cả khi mở từ khung bên.
      if (msg.screen === 'M9') await d.recheck();
      return;
    case 'openExternal':
      d.openExternal(msg.url);
      return;
    case 'env.recheck':
      await d.recheck();
      return;
    case 'ai.probe':
      await d.testAi();
      return;
    case 'run.pause':
      d.pauseRun();
      return;
    case 'run.demo':
    case 'run.resume':
      try {
        assertTrusted(d.isTrusted());
      } catch (e) {
        d.postError((e as Error).message);
        return;
      }
      if (msg.type === 'run.demo') d.runDemo();
      else d.resumeRun();
      return;
  }
}
