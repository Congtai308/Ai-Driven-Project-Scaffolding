// Hiệu ứng "đang chạy" dùng chung (giao diện bản 4): chỉ gắn khi thật sự đang chạy; keyframes ở style.css
// (khối fx:start…fx:end) nằm trong prefers-reduced-motion: no-preference nên tự tắt khi người dùng giảm chuyển động.
import { avatar } from './art.js';

export type FxClass = 'breath' | 'shim' | 'pulse' | 'ring' | 'flow' | 'spark' | 'caret' | 'sweep';

/** Lớp hiệu ứng (có dấu cách đầu) khi đang chạy, chuỗi rỗng khi không. */
export function fxRun(running: boolean, ...cls: FxClass[]): string {
  return running && cls.length ? ` ${cls.map((c) => `fx-${c}`).join(' ')}` : '';
}

const clamp = (n: number) => Math.min(100, Math.max(0, Math.round(Number.isFinite(n) ? n : 0)));

/** Vạch tiến độ: độ rộng qua data-w (CSP chặn style nội tuyến); đang chạy thì có dải sáng và đầu vạch nhấp nháy. */
export function progressBar(pct: number, running: boolean, label: string): string {
  const w = clamp(pct);
  const attr = label.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  return `<span class="fxbar" role="img" aria-label="${attr}"><i data-w="${w}"${running ? ' class="fx-shim"' : ''}></i>${running ? `<b class="head fx-pulse" data-l="${w}"></b>` : ''}</span>`;
}

/** Ảnh Agent; đang chạy thì có vòng xoay quanh. */
export function ringAvatar(agent: string, size: 20 | 24 | 28 | 44, running: boolean): string {
  return running ? `<span class="ring fx-ring">${avatar(agent, size)}</span>` : avatar(agent, size);
}
