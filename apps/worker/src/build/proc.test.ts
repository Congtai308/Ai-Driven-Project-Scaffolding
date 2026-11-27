import { createServer, type Server } from 'node:http';
import { createServer as createNetServer } from 'node:net';
import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';
import { isPortFree, killTree, spawnTracked, waitForHttp } from './proc';

const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('spawnTracked', () => {
  it('trả mã thoát của tiến trình', async () => {
    const p = spawnTracked(process.execPath, ['-e', 'process.exit(3)'], { cwd: process.cwd(), env: { ...process.env } as Record<string, string> });
    expect(await p.done).toBe(3);
  });

  it('chuyển stdout cho onStdout', async () => {
    let out = '';
    const p = spawnTracked(process.execPath, ['-e', 'console.log("xin chào")'], { cwd: process.cwd(), env: { ...process.env } as Record<string, string>, onStdout: (s) => { out += s; } });
    await p.done;
    expect(out).toContain('xin chào');
  });
});

describe('killTree', () => {
  it('kills grandchildren – diệt cả tiến trình cháu', async () => {
    const script = `const { spawn } = require('node:child_process');
      const c = spawn(process.execPath, ['-e', 'setInterval(()=>{},1000)'], { stdio: 'ignore' });
      console.log('GRAND=' + c.pid); setInterval(()=>{},1000);`;
    let out = '';
    const p = spawnTracked(process.execPath, ['-e', script], { cwd: process.cwd(), env: { ...process.env } as Record<string, string>, onStdout: (s) => { out += s; } });
    for (let i = 0; i < 50 && !/GRAND=\d+/.test(out); i++) await sleep(100);
    const grand = Number(/GRAND=(\d+)/.exec(out)![1]);
    expect(alive(grand)).toBe(true);
    await killTree(p.pid);
    await p.done;
    for (let i = 0; i < 30 && alive(grand); i++) await sleep(100);
    expect(alive(grand)).toBe(false);
  }, 15_000);
});

describe('isPortFree', () => {
  it('false khi có server đang nghe, true sau khi đóng', async () => {
    const srv = createNetServer();
    await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r));
    const port = (srv.address() as AddressInfo).port;
    expect(await isPortFree(port)).toBe(false);
    await new Promise<void>((r) => srv.close(() => r()));
    expect(await isPortFree(port)).toBe(true);
  });

  it('false khi tiến trình khác nghe trên 0.0.0.0 (kiểu Docker trên Windows)', async () => {
    const srv = createNetServer();
    await new Promise<void>((r) => srv.listen(0, '0.0.0.0', r));
    const port = (srv.address() as AddressInfo).port;
    try {
      expect(await isPortFree(port)).toBe(false);
    } finally {
      await new Promise<void>((r) => srv.close(() => r()));
    }
  });
});

describe('waitForHttp', () => {
  it('true khi server trả 200 sau 1,5 giây', async () => {
    const probe = createNetServer();
    await new Promise<void>((r) => probe.listen(0, '127.0.0.1', r));
    const port = (probe.address() as AddressInfo).port;
    await new Promise<void>((r) => probe.close(() => r()));
    let srv: Server | undefined;
    setTimeout(() => { srv = createServer((_q, s) => { s.end('ok'); }).listen(port, '127.0.0.1'); }, 1500);
    try {
      expect(await waitForHttp(`http://127.0.0.1:${port}/`, 8000)).toBe(true);
    } finally {
      srv?.close();
    }
  }, 12_000);

  it('false khi hết hạn mà cổng vẫn đóng', async () => {
    expect(await waitForHttp('http://127.0.0.1:1/', 1000)).toBe(false);
  });
});

