import { describe, expect, it } from 'vitest';
import { canCancel, canStartBuild } from './build-guard';

const okGen = { kind: 'generate', status: 'DONE', report: { ok: true }, outDir: 'x' };

describe('canStartBuild', () => {
  it('chưa có gói hợp lệ → từ chối', () => {
    expect(canStartBuild([], false)).toEqual({ ok: false, message: 'Dự án chưa có gói hợp lệ' });
    expect(canStartBuild([{ kind: 'generate', status: 'DONE', report: { ok: false }, outDir: 'x' }], false)).toEqual({ ok: false, message: 'Dự án chưa có gói hợp lệ' });
  });

  it('đang có build xếp hàng/chạy/đang hủy → từ chối', () => {
    for (const status of ['QUEUED', 'RUNNING', 'CANCELLING']) {
      expect(canStartBuild([okGen, { kind: 'build', status, report: null, outDir: null }], false)).toEqual({ ok: false, message: 'Đang build' });
    }
  });

  it('gói hợp lệ → cho build mới', () => {
    expect(canStartBuild([okGen, { kind: 'build', status: 'DONE', report: {}, outDir: 'b' }], false)).toEqual({ ok: true });
  });

  it('tiếp tục: build gần nhất dừng/lỗi có thư mục → trả resumeDir', () => {
    const runs = [okGen, { kind: 'build', status: 'FAILED', report: {}, outDir: 'old' }, { kind: 'build', status: 'CANCELLED', report: {}, outDir: 'last' }];
    expect(canStartBuild(runs, true)).toEqual({ ok: true, resumeDir: 'last' });
  });

  it('tiếp tục nhưng build gần nhất đã xong → từ chối', () => {
    expect(canStartBuild([okGen, { kind: 'build', status: 'DONE', report: {}, outDir: 'b' }], true)).toEqual({ ok: false, message: 'Không có build dang dở để tiếp tục' });
  });
});

describe('canCancel', () => {
  it('chỉ hủy được build QUEUED/RUNNING', () => {
    expect(canCancel({ kind: 'build', status: 'RUNNING' })).toBe(true);
    expect(canCancel({ kind: 'build', status: 'QUEUED' })).toBe(true);
    expect(canCancel({ kind: 'build', status: 'DONE' })).toBe(false);
    expect(canCancel({ kind: 'generate', status: 'RUNNING' })).toBe(false);
  });
});
