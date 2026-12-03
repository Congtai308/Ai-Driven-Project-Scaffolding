import { access, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { acquireLock } from './lock.js';

let root: string;
beforeEach(async () => { root = await mkdtemp(join(tmpdir(), 'NGUYỄN CÔNG TÀI lock ')); });
afterEach(() => rm(root, { recursive: true, force: true }));

describe('run.lock', () => {
  it('lần thứ hai bị từ chối khi tiến trình giữ lock còn sống', async () => {
    const release = await acquireLock(root, () => true);
    await expect(acquireLock(root, () => true)).rejects.toMatchObject({ code: 'LOCKED' });
    await release();
  });

  it('lấy lại lock của tiến trình đã chết', async () => {
    await writeFile(join(root, 'run.lock'), JSON.stringify({ pid: 999999, startedAt: '2026-12-03T08:00:00.000Z' }));
    const release = await acquireLock(root, () => false);
    await release();
  });

  it('lock hỏng (không đọc được) thì coi như đã chết', async () => {
    await writeFile(join(root, 'run.lock'), 'rác');
    const release = await acquireLock(root, () => true);
    await release();
  });

  it('nhả lock thì xóa run.lock', async () => {
    const release = await acquireLock(root, () => true);
    await release();
    await expect(access(join(root, 'run.lock'))).rejects.toBeTruthy();
  });
});
