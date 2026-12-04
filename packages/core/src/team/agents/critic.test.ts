import { describe, expect, it } from 'vitest';
import { G1_THRESHOLD } from '@aipco/contracts';
import { scoreQuality } from './critic';
import { sample } from './fixtures';

describe('scoreQuality (chấm 29148 bằng code)', () => {
  it('bộ mẫu đầy đủ đạt 100 điểm, không có phát hiện', () => {
    const s = sample();
    const r = scoreQuality(s.confirmed, s.spec, s.domain, s.acceptance);
    expect(r.findings).toEqual([]);
    expect(r.score).toBe(100);
  });

  it('từ mơ hồ làm mất điểm đơn nghĩa, phát hiện gửi Spec', () => {
    const s = sample();
    s.spec.requirements[0]!.result = 'Hệ thống phản hồi nhanh và thân thiện';
    const r = scoreQuality(s.confirmed, s.spec, s.domain, s.acceptance);
    expect(r.byCriterion.unambiguous).toBe(50);
    expect(r.findings).toContainEqual(expect.objectContaining({ target: 'R01', criterion: 'unambiguous', owner: 'spec' }));
    expect(r.findings[0]!.message).toContain('nhanh');
  });

  it('bắt cả từ Validator bộ khung cấm (tùy chọn, TODO) ở ràng buộc và thông báo lỗi', () => {
    const s = sample();
    s.spec.requirements[0]!.constraints.push('Mật khẩu tùy chọn độ dài');
    s.spec.requirements[1]!.errors[0]!.message = 'TODO viết thông báo';
    const r = scoreQuality(s.confirmed, s.spec, s.domain, s.acceptance);
    expect(r.byCriterion.unambiguous).toBe(0);
    expect(r.findings.filter((f) => f.criterion === 'unambiguous').map((f) => f.target)).toEqual(['R01', 'R02']);
  });

  it('"tốt nghiệp" không bị coi là từ mơ hồ', () => {
    const s = sample();
    s.spec.requirements[0]!.description = 'Lưu năm tốt nghiệp của học viên';
    expect(scoreQuality(s.confirmed, s.spec, s.domain, s.acceptance).byCriterion.unambiguous).toBe(100);
  });

  it('requirement thiếu kịch bản lỗi: mất điểm kiểm chứng được, phát hiện gửi Tiêu chí chấp nhận', () => {
    const s = sample();
    s.acceptance.scenarios = s.acceptance.scenarios.filter((x) => !(x.requirement === 'R02' && x.kind === 'error'));
    const r = scoreQuality(s.confirmed, s.spec, s.domain, s.acceptance);
    expect(r.findings).toContainEqual(expect.objectContaining({ target: 'R02', criterion: 'verifiable', owner: 'acceptance' }));
    expect(r.score).toBeLessThan(100);
  });

  it('chức năng không có requirement và vai trò lạ: mất điểm truy vết', () => {
    const s = sample();
    s.confirmed.features.push({ id: 'F09', name: 'Xuất báo cáo', description: '', module: 'reports', priority: 'Should' });
    s.spec.requirements[1]!.roles = ['ROLE-GHOST'];
    const r = scoreQuality(s.confirmed, s.spec, s.domain, s.acceptance);
    expect(r.findings).toContainEqual(expect.objectContaining({ target: 'F09', criterion: 'traceable', owner: 'spec' }));
    expect(r.findings).toContainEqual(expect.objectContaining({ target: 'R02', criterion: 'traceable', owner: 'spec' }));
  });

  it('trạng thái không có đường vào và requirement không vai trò nào được phép: mất điểm đầy đủ, gửi Mô hình nghiệp vụ', () => {
    const s = sample();
    s.domain.states[0]!.states.push('Lưu trữ');
    s.domain.permissions = s.domain.permissions.filter((p) => p.requirement !== 'R02');
    const r = scoreQuality(s.confirmed, s.spec, s.domain, s.acceptance);
    expect(r.findings).toContainEqual(expect.objectContaining({ target: 'ST-ORDER', criterion: 'complete', owner: 'domain' }));
    expect(r.findings).toContainEqual(expect.objectContaining({ target: 'R02', criterion: 'complete', owner: 'domain' }));
  });

  it(`ngưỡng G1 là ${G1_THRESHOLD}`, () => {
    expect(G1_THRESHOLD).toBe(85);
  });
});
