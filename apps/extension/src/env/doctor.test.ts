import { describe, expect, it } from 'vitest';
import type { EnvCheck } from '@aipco/contracts';
import { runDoctor, type Exec, type SysInfo } from './doctor.js';

type Out = { code: number; stdout: string; stderr: string };
const ok = (stdout: string): Out => ({ code: 0, stdout, stderr: '' });
const notFound: Out = { code: 127, stdout: '', stderr: '' };

function fakeExec(map: Record<string, Out>): Exec {
  return async (cmd, args) => map[[cmd, ...args].join(' ')] ?? notFound;
}

const healthy: Record<string, Out> = {
  'node --version': ok('v22.21.1\n'),
  'git --version': ok('git version 2.47.0.windows.2\n'),
  'claude --version': ok('2.4.1 (Claude Code)\n'),
  'docker --version': ok('Docker version 29.1.2, build abc\n'),
  'docker info --format {{.ServerVersion}}': ok('29.1.2\n'),
};
const sys: SysInfo = { totalMemGB: 16, freeMemGB: 7.8, freeDiskGB: 120, editorVersion: '1.108.2', editorName: 'Visual Studio Code', githubSignedIn: true };
const now = () => new Date('2026-12-03T08:00:00.000Z');
const pick = async (map: Record<string, Out>, s: SysInfo, id: string): Promise<EnvCheck> =>
  (await runDoctor(fakeExec(map), s, now)).checks.find((c) => c.id === id)!;

describe('runDoctor', () => {
  it('đủ 8 mục theo đúng thứ tự', async () => {
    const r = await runDoctor(fakeExec(healthy), sys, now);
    expect(r.checks.map((c) => c.id)).toEqual(['editor', 'node', 'git', 'claude', 'docker', 'ram', 'disk', 'github']);
    expect(r.checkedAt).toBe('2026-12-03T08:00:00.000Z');
    expect(r.checks.every((c) => c.status === 'ok')).toBe(true);
  });

  it('node 22 đạt, node 20 thiếu', async () => {
    expect(await pick(healthy, sys, 'node')).toMatchObject({ status: 'ok', found: '22.21.1', installable: true });
    expect((await pick({ ...healthy, 'node --version': ok('v20.11.0') }, sys, 'node')).status).toBe('missing');
  });

  it('đọc đúng phiên bản git của Windows', async () => {
    expect(await pick(healthy, sys, 'git')).toMatchObject({ status: 'ok', found: '2.47.0' });
    expect((await pick({ ...healthy, 'git --version': ok('git version 2.39.1') }, sys, 'git')).status).toBe('missing');
  });

  it('không có claude thì thiếu và cài giúp được', async () => {
    expect(await pick({ ...healthy, 'claude --version': notFound }, sys, 'claude')).toMatchObject({ status: 'missing', installable: true, found: null });
  });

  it('docker đã cài nhưng chưa chạy thì cảnh báo mở Docker Desktop', async () => {
    const c = await pick({ ...healthy, 'docker info --format {{.ServerVersion}}': { code: 1, stdout: '', stderr: 'error during connect' } }, sys, 'docker');
    expect(c.status).toBe('warn');
    expect(c.hint).toContain('Docker Desktop');
    expect(c.installable).toBe(false);
  });

  it('không có docker thì thiếu', async () => {
    const map = { ...healthy };
    delete map['docker --version'];
    delete map['docker info --format {{.ServerVersion}}'];
    expect((await pick(map, sys, 'docker')).status).toBe('missing');
  });

  it('RAM 8 GB thì cảnh báo, ổ đĩa dưới 5 GB thì thiếu', async () => {
    expect((await pick(healthy, { ...sys, totalMemGB: 8 }, 'ram')).status).toBe('warn');
    expect((await pick(healthy, { ...sys, freeDiskGB: 3 }, 'disk')).status).toBe('missing');
  });

  it('editor cũ hơn 1.107 thì thiếu', async () => {
    expect((await pick(healthy, { ...sys, editorVersion: '1.106.3' }, 'editor')).status).toBe('missing');
    expect((await pick(healthy, { ...sys, editorVersion: '1.107.0' }, 'editor')).status).toBe('ok');
  });

  it('chưa đăng nhập GitHub thì không bắt buộc', async () => {
    expect((await pick(healthy, { ...sys, githubSignedIn: false }, 'github')).status).toBe('optional');
  });
});

describe('defaultExec', () => {
  it('lệnh không có trong PATH thì trả 127', async () => {
    const { defaultExec } = await import('./doctor.js');
    expect((await defaultExec('aipso-khong-co-lenh-nay', ['--version'])).code).toBe(127);
  }, 30_000);
});
