import { describe, expect, it } from 'vitest';
import { ownedRoots } from './owned';

const B = 'D:\\projects\\aipco-builds';
const procs = [
  { pid: 1, ppid: 0, cmd: 'explorer.exe' },
  { pid: 10, ppid: 1, cmd: `"node" "${B}\\shopvn-ab\\node_modules\\concurrently\\dist\\bin\\index.js" -k -n fe,be` },
  { pid: 11, ppid: 10, cmd: 'cmd.exe /d /s /c npm run dev:fe' },
  { pid: 12, ppid: 11, cmd: `"node" "${B}\\shopvn-ab\\frontend\\node_modules\\.bin\\..\\vite\\bin\\vite.js" --port 3000` },
  { pid: 20, ppid: 1, cmd: 'node D:\\other-app\\server.js' },
];

describe('ownedRoots', () => {
  it('cổng do web trong thư mục build giữ → trả tiến trình xa nhất còn nằm trong thư mục build', () => {
    expect(ownedRoots(procs, [12], B)).toEqual([10]);
  });

  it('cổng do ứng dụng khác giữ → không đụng tới', () => {
    expect(ownedRoots(procs, [20], B)).toEqual([]);
  });

  it('không phân biệt hoa thường và / với \\, không trùng', () => {
    expect(ownedRoots(procs, [12, 12, 11], 'd:/projects/AIPCO-BUILDS')).toEqual([10]);
  });

  it('chuỗi cha có vòng lặp/thiếu cha vẫn dừng', () => {
    expect(ownedRoots([{ pid: 5, ppid: 5, cmd: `${B}\\x\\vite.js` }], [5], B)).toEqual([5]);
  });
});
