import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { AipsoStore } from '../store/aipso-store.js';
import { createRunStore } from './run-store.js';

let dir: string;
beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), 'NGUYỄN CÔNG TÀI rs ')); });
afterEach(() => rm(dir, { recursive: true, force: true }));

describe('createRunStore', () => {
  it('read trả null khi chưa có file; list trả [] khi chưa có thư mục', async () => {
    const rs = createRunStore(new AipsoStore(dir));
    expect(await rs.read('spec/spec.json', z.unknown())).toBeNull();
    expect(await rs.list('issues')).toEqual([]);
  });
  it('ghi rồi đọc lại, list thấy file', async () => {
    const rs = createRunStore(new AipsoStore(dir));
    await rs.write('issues/T-001.json', { a: 1 });
    expect(await rs.read('issues/T-001.json', z.object({ a: z.number() }))).toEqual({ a: 1 });
    expect(await rs.list('issues')).toEqual(['T-001.json']);
  });
});
