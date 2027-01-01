import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Shell } from '@aipco/core/team';
import { describe, expect, it } from 'vitest';
import { cancelDeploy, deployView, lanAddress, runDeployAction, type DeployUi } from './deploy-action.js';

function setup(o: { busy?: boolean; agree?: boolean; docker?: boolean } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'aipso-dep-'));
  mkdirSync(join(dir, 'backend'), { recursive: true });
  writeFileSync(join(dir, 'package.json'), '{}');
  const commands: string[] = [];
  const said: string[] = [];
  const shell = {
    run: async (cmd: string, args: string[]) => {
      commands.push(`${cmd} ${args.join(' ')}`);
      if (args[0] === 'info' && o.docker === false) return { code: 1, tail: '', ms: 1 };
      return { code: 0, tail: args.includes('logs') ? 'https://thu-nghiem.trycloudflare.com' : '', ms: 1 };
    },
    portFree: async () => true,
    httpGet: async () => ({ status: 200, body: '' }),
  } as unknown as Shell;
  const ui: DeployUi = {
    shell,
    busy: () => !!o.busy,
    confirm: async (text) => (said.push(`hỏi:${text}`), o.agree ?? false),
    progress: async (_title, run) => run(() => {}, new AbortController().signal),
    done: (text, url) => said.push(`xong:${url ?? ''}:${text}`),
    warn: (text) => said.push(`cảnh báo:${text}`),
    error: (text) => said.push(`lỗi:${text}`),
    lan: () => '192.168.1.7',
    changed: () => {},
  };
  return { dir, ui, commands, said };
}

describe('nút Deploy (S2-145)', () => {
  it('Deploy: bật bản thật, báo địa chỉ trên máy và trong mạng', async () => {
    const s = setup();
    await runDeployAction('deploy', s.dir, s.dir, s.ui);
    expect(s.said.join()).toContain('xong:http://localhost:8080:');
    expect(s.said.join()).toContain('http://192.168.1.7:8080');
  });

  it('đội Agent đang chạy thì không deploy', async () => {
    const s = setup({ busy: true });
    await runDeployAction('deploy', s.dir, s.dir, s.ui);
    expect(s.commands).toEqual([]);
    expect(s.said[0]).toMatch(/^cảnh báo:.*đang chạy/);
  });

  it('link công khai hỏi trước, nói rõ ai có link cũng đăng nhập được; không đồng ý thì không làm gì', async () => {
    const no = setup();
    await runDeployAction('deployPublic', no.dir, no.dir, no.ui);
    expect(no.said[0]).toMatch(/^hỏi:.*tài khoản quản trị mẫu/);
    expect(no.commands).toEqual([]);
    const yes = setup({ agree: true });
    await runDeployAction('deployPublic', yes.dir, yes.dir, yes.ui);
    expect(yes.said.at(-1)).toContain('xong:https://thu-nghiem.trycloudflare.com:');
  });

  it('Docker chưa mở thì báo lỗi rõ; dừng khi chưa deploy thì nói chưa có gì đang chạy', async () => {
    const s = setup({ docker: false });
    await runDeployAction('deploy', s.dir, s.dir, s.ui);
    expect(s.said[0]).toMatch(/^lỗi:.*Docker Desktop/);
    const stop = setup();
    await runDeployAction('deployStop', stop.dir, stop.dir, stop.ui);
    expect(stop.said[0]).toMatch(/Chưa có bản deploy/);
  });

  it('địa chỉ trong mạng: ưu tiên 192.168, bỏ card ảo và địa chỉ nội bộ', () => {
    const net = (address: string, internal = false) => ({ address, family: 'IPv4', internal }) as never;
    expect(lanAddress({ 'vEthernet (WSL)': [net('172.20.0.1')], Loopback: [net('127.0.0.1', true)], 'Wi-Fi': [net('192.168.1.7')] })).toBe('192.168.1.7');
    expect(lanAddress({ Loopback: [net('127.0.0.1', true)] })).toBeNull();
  });
});

describe('link hiện ngay trên màn hình, không chỉ ở thông báo', () => {
  const up = async () => true;

  it('deploy xong thì nhớ link; mở online thêm link công khai; deploy lại giữ link đó; dừng thì hết', async () => {
    const s = setup({ agree: true });
    expect(await deployView(s.dir, up)).toEqual({ state: 'off' });
    await runDeployAction('deploy', s.dir, s.dir, s.ui);
    expect(await deployView(s.dir, up)).toEqual({ state: 'on', url: 'http://localhost:8080', lan: 'http://192.168.1.7:8080' });
    await runDeployAction('deployPublic', s.dir, s.dir, s.ui);
    const online = { state: 'on', url: 'http://localhost:8080', lan: 'http://192.168.1.7:8080', public: 'https://thu-nghiem.trycloudflare.com' };
    expect(await deployView(s.dir, up)).toEqual(online);
    await runDeployAction('deployStop', s.dir, s.dir, s.ui);
    expect(await deployView(s.dir, up)).toEqual({ state: 'off' });
  });

  it('web không còn trả lời (tắt máy, tắt Docker) thì không đưa link chết ra', async () => {
    const s = setup();
    await runDeployAction('deploy', s.dir, s.dir, s.ui);
    expect(await deployView(s.dir, async () => false)).toEqual({ state: 'off', canStop: true });
  });

  it('đang đóng gói thì báo bước đang làm; bấm Hủy thì dừng và nói đã hủy', async () => {
    const s = setup();
    const seen: unknown[] = [];
    s.ui.changed = () => void seen.push(null);
    s.ui.progress = async (_t, run) =>
      run(() => {}, new AbortController().signal);
    const shell = s.ui.shell;
    s.ui.shell = {
      ...shell,
      run: async (cmd, args, o) => {
        if (!args.includes('--build')) return shell.run(cmd, args, o);
        expect((await deployView(s.dir, up)).state).toBe('busy');
        cancelDeploy(s.dir);
        expect(o.signal?.aborted).toBe(true);
        return { code: 1, tail: 'killed', ms: 1, timedOut: false };
      },
    };
    await runDeployAction('deploy', s.dir, s.dir, s.ui);
    expect(s.said.at(-1)).toMatch(/^cảnh báo:.*đã hủy/);
    expect(seen.length).toBeGreaterThanOrEqual(2);
    // Container có thể đã lên một phần: vẫn cho nút Dừng.
    expect((await deployView(s.dir, up)).state).toBe('off');
  });
});

describe('vẫn dừng được khi màn hình không biết web còn chạy', () => {
  it('đã từng deploy (có file compose) mà không có link thì vẫn cho nút Dừng', async () => {
    const s = setup();
    expect(await deployView(s.dir, async () => false)).toEqual({ state: 'off' });
    await runDeployAction('deploy', s.dir, s.dir, s.ui);
    expect(await deployView(s.dir, async () => false)).toEqual({ state: 'off', canStop: true });
  });

  it('đã bấm Dừng thì hết nút Dừng; deploy lại mà hỏng thì nút Dừng quay lại', async () => {
    const s = setup();
    await runDeployAction('deploy', s.dir, s.dir, s.ui);
    await runDeployAction('deployStop', s.dir, s.dir, s.ui);
    expect(await deployView(s.dir, async () => false)).toEqual({ state: 'off' });
    const broken = setup({ docker: false });
    await runDeployAction('deploy', s.dir, s.dir, broken.ui);
    expect(await deployView(s.dir, async () => false)).toEqual({ state: 'off', canStop: true });
  });
});
