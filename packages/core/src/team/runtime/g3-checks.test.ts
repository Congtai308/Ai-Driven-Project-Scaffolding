import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fakeShell } from './fake-shell';
import { G3Blocked, installChanged, runG3Checks } from './g3-checks';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'g3 khung '));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));
// Thăm dò health không chờ thật (test chạy nhanh).
const fast = { pollMs: 1 };

describe('runG3Checks: 6 bước G3 chạy thật trên khung', () => {
  it('đủ đạt: đúng thứ tự, health có db ok, luôn tắt backend', async () => {
    const sh = fakeShell();
    const steps = await runG3Checks(dir, sh, fast);
    expect(steps.map((s) => [s.id, s.ok])).toEqual([['install', true], ['lint', true], ['typecheck', true], ['build', true], ['test', true], ['health', true]]);
    expect(sh.calls).toEqual([
      'docker info',
      'npm install --prefer-offline --no-audit --no-fund',
      'npm run lint',
      'npm run typecheck',
      'npm run build',
      'npm test',
      'npm run db:up',
      'start node backend/dist/main.js',
    ]);
    expect(sh.stops).toBe(1);
  });

  it('có package-lock.json thì npm ci', async () => {
    writeFileSync(join(dir, 'package-lock.json'), '{}');
    const sh = fakeShell();
    await runG3Checks(dir, sh, fast);
    expect(sh.calls[1]).toBe('npm ci --prefer-offline --no-audit --no-fund');
  });

  it('cài xong ghi dấu: lần sau package.json và lockfile không đổi thì bỏ qua cài (npm ci không xóa node_modules cài lại)', async () => {
    writeFileSync(join(dir, 'package.json'), '{"name":"khung"}');
    writeFileSync(join(dir, 'package-lock.json'), '{"lockfileVersion":3}');
    await runG3Checks(dir, fakeShell(), fast);
    const again = fakeShell();
    const steps = await runG3Checks(dir, again, fast);
    expect(again.calls.filter((c) => c.startsWith('npm ci') || c.startsWith('npm install'))).toEqual([]);
    expect(steps[0]).toMatchObject({ id: 'install', ok: true });
    expect(steps[0]!.tail).toMatch(/bỏ qua/);
    // Đổi thư viện (package.json khác): cài lại.
    writeFileSync(join(dir, 'package.json'), '{"name":"khung","dependencies":{"a":"1.0.0"}}');
    const changed = fakeShell();
    await runG3Checks(dir, changed, fast);
    expect(changed.calls[1]).toBe('npm ci --prefer-offline --no-audit --no-fund');
  });

  it('cài lỗi: không ghi dấu, lần sau cài lại', async () => {
    writeFileSync(join(dir, 'package-lock.json'), '{}');
    await runG3Checks(dir, fakeShell({ results: { 'npm ci --prefer-offline --no-audit --no-fund': { code: 1, tail: 'ERR' } } }), fast);
    const again = fakeShell();
    await runG3Checks(dir, again, fast);
    expect(again.calls[1]).toBe('npm ci --prefer-offline --no-audit --no-fund');
  });

  it('Docker chưa chạy: dừng, báo bật Docker', async () => {
    const sh = fakeShell({ results: { 'docker info': { code: 1 } } });
    await expect(runG3Checks(dir, sh, fast)).rejects.toThrow(new G3Blocked('Docker chưa chạy. Bật Docker Desktop rồi bấm Chạy tiếp.'));
    expect(sh.calls).toEqual(['docker info']);
  });

  it('cổng 4000 bận: dừng, báo tắt chương trình đang dùng cổng', async () => {
    const sh = fakeShell({ busyPorts: [4000] });
    await expect(runG3Checks(dir, sh, fast)).rejects.toThrow(/Cổng 4000 đang bận, thường do web của một dự án khác đang chạy.*Tắt web đó rồi bấm Chạy tiếp/);
  });

  it('cổng 5432 bị DB của dự án khác giữ: dừng, nêu tên container và thư mục (không để Agent đổi cổng, L-12)', async () => {
    const other = JSON.stringify({ Names: 'quancafe-db-1', Labels: 'com.docker.compose.project=quancafe,com.docker.compose.project.working_dir=D:\\caphe\\quancafe' });
    const sh = fakeShell({ busyPorts: [5432], results: { 'docker ps --filter publish=5432 --format json': { code: 0, tail: other } } });
    await expect(runG3Checks(dir, sh, fast)).rejects.toThrow(/Cổng 5432 đang bị database của dự án khác chiếm \(container quancafe-db-1, thư mục D:\\caphe\\quancafe\)/);
    expect(sh.calls).not.toContain('npm install');
  });

  it('cổng 5432 là DB của chính khung (lần chạy trước): chạy tiếp bình thường', async () => {
    const self = JSON.stringify({ Names: 'khung-db-1', Labels: `com.docker.compose.project.working_dir=${dir.toUpperCase()}\\` });
    const sh = fakeShell({ busyPorts: [5432], results: { 'docker ps --filter publish=5432 --format json': { code: 0, tail: self } } });
    const steps = await runG3Checks(dir, sh, fast);
    expect(steps.every((s) => s.ok)).toBe(true);
  });

  it('cổng 5432 bận bởi chương trình ngoài Docker: dừng, báo tắt', async () => {
    const sh = fakeShell({ busyPorts: [5432] });
    await expect(runG3Checks(dir, sh, fast)).rejects.toThrow(/ngoài Docker/);
  });

  it('typecheck lỗi: dừng ở bước đó, không build', async () => {
    const sh = fakeShell({ results: { 'npm run typecheck': { code: 2, tail: "error TS2304: Cannot find name 'x'." } } });
    const steps = await runG3Checks(dir, sh, fast);
    expect(steps.map((s) => s.id)).toEqual(['install', 'lint', 'typecheck']);
    expect(steps[2]).toMatchObject({ ok: false, tail: "error TS2304: Cannot find name 'x'." });
    expect(sh.calls).not.toContain('npm run build');
  });

  it('from lint: không cài lại thư viện', async () => {
    const sh = fakeShell();
    const steps = await runG3Checks(dir, sh, { ...fast, from: 'lint' });
    expect(steps[0]!.id).toBe('lint');
    expect(sh.calls).not.toContain('npm install');
  });

  it('health: 503 rồi 200 db ok thì đạt', async () => {
    const sh = fakeShell({ http: [null, { status: 503, body: '{"status":"error","db":"down"}' }, { status: 200, body: '{"status":"ok","db":"ok"}' }] });
    expect((await runG3Checks(dir, sh, fast)).at(-1)).toMatchObject({ id: 'health', ok: true });
  });

  it('health: backend thoát khi khởi động thì trượt ngay, có log backend, đã tắt', async () => {
    const sh = fakeShell({ startExitCode: 1, http: [null] });
    const last = (await runG3Checks(dir, sh, { pollMs: 1, healthTimeoutMs: 60_000 })).at(-1)!;
    expect(last).toMatchObject({ id: 'health', ok: false });
    expect(last.tail).toContain('Cannot find module');
    expect(sh.stops).toBe(1);
  });

  it('health: quá thời gian mà DB vẫn down thì trượt', async () => {
    const sh = fakeShell({ http: [{ status: 503, body: '{"status":"error","db":"down"}' }] });
    const last = (await runG3Checks(dir, sh, { pollMs: 1, healthTimeoutMs: 20 })).at(-1)!;
    expect(last).toMatchObject({ id: 'health', ok: false });
    expect(last.tail).toContain('db');
  });

  it('hủy giữa chừng: tắt backend, báo đã hủy', async () => {
    const ac = new AbortController();
    const sh = fakeShell({ http: [null], onRun: (l) => l === 'npm run db:up' && ac.abort() });
    await expect(runG3Checks(dir, sh, { ...fast, signal: ac.signal })).rejects.toThrow('Đã hủy');
  });
});

describe('cache npm cũ (L-51)', () => {
  it('--prefer-offline báo ETARGET: cài lại một lần với dữ liệu mới từ registry', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'aipso-etarget-'));
    try {
      const sh = fakeShell({ results: { 'npm install --prefer-offline --no-audit --no-fund': { code: 1, tail: 'npm error code ETARGET' } } });
      const r = await installChanged(dir, sh);
      expect(r.ok).toBe(true);
      expect(sh.calls).toEqual(['npm install --prefer-offline --no-audit --no-fund', 'npm install --prefer-online --no-audit --no-fund']);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('installChanged (S2-81: build đổi gói font theo giao diện M11)', () => {
  it('đã có lockfile vẫn npm install (npm ci lỗi khi package.json lệch lockfile), ghi dấu để G4 không cài lại', async () => {
    writeFileSync(join(dir, 'package.json'), '{"name":"khung"}');
    writeFileSync(join(dir, 'package-lock.json'), '{"lockfileVersion":3}');
    const sh = fakeShell();
    const r = await installChanged(dir, sh);
    expect(r.ok).toBe(true);
    expect(sh.calls).toEqual(['npm install --prefer-offline --no-audit --no-fund']);
    const again = fakeShell();
    await runG3Checks(dir, again, fast);
    expect(again.calls.filter((c) => c.startsWith('npm ci') || c.startsWith('npm install'))).toEqual([]);
  });
});
