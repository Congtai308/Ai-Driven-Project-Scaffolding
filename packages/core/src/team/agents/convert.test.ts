import { describe, expect, it } from 'vitest';
import { planArchitecture } from './arch';
import { answerMap, entityName, folderName, projectInput, toAnalysis } from './convert';
import { sample } from './fixtures';

describe('chuyển kết quả phân tích SRS sang dạng bộ sinh khung', () => {
  it('thư mục khung: tên dự án bỏ dấu, kebab-case, không rỗng', () => {
    expect(folderName('Quán Cà Phê Online', 'x')).toBe('quan-ca-phe-online');
    expect(folderName('Đặt lịch  Spa & Nail!!', 'x')).toBe('dat-lich-spa-nail');
    expect(folderName('!!!', 'du-phong')).toBe('du-phong');
    expect(folderName('a'.repeat(80), 'x')).toHaveLength(50);
  });

  it('tên entity PascalCase từ mã ENT-', () => {
    expect(entityName('ENT-ORDER_ITEM')).toBe('OrderItem');
    expect(entityName('ENT-USER')).toBe('User');
  });

  it('vai trò nghiệp vụ giữ nguyên, không gộp vào 4 loại cố định; requirement giữ lỗi nguyên văn và kịch bản GWT', () => {
    const s = sample();
    s.domain.roles.push({ code: 'ROLE-BARISTA', name: 'Pha chế', kind: 'staff', description: 'Pha đồ uống' });
    s.spec.requirements[1]!.roles = ['ROLE-CUSTOMER', 'ROLE-BARISTA'];
    const a = toAnalysis(s.proposal, s.confirmed, s.spec, s.domain, s.acceptance, planArchitecture(s.confirmed, s.spec, s.domain));
    expect(a.roles.map((r) => [r.id, r.name, r.kind])).toEqual([
      ['GUEST', 'Khách chưa đăng nhập', 'guest'],
      ['CUSTOMER', 'Khách hàng', 'customer'],
      ['STAFF', 'Nhân viên', 'staff'],
      ['BARISTA', 'Pha chế', 'staff'],
    ]);
    const r2 = a.requirements.find((r) => r.id === 'R02')!;
    expect(r2.roles).toEqual(['CUSTOMER', 'BARISTA']);
    expect(r2.edgeCases).toEqual([{ case: 'Món đã hết', result: 'Món này đã hết, vui lòng chọn món khác' }]);
    expect(r2.acceptance).toHaveLength(3);
    expect(r2.constraints).toContain('Điều kiện: Đã đăng nhập');
    // Module auth nhận thêm phạm vi SEC (bảo mật chung) như bộ khung yêu cầu.
    expect(a.modules.find((m) => m.id === 'auth')!.requirements).toEqual(['R01', 'SEC']);
    expect(a.modules.find((m) => m.id === 'orders')!.entities).toEqual(['Order']);
    expect(a.project.outOfScope).toEqual(['Tích điểm']);
    expect(a.clarifications).toEqual([{ id: 'Q1', question: 'Có thanh toán online không?', options: ['Có', 'Không'], default: 'Không' }]);
  });

  it('đầu vào dự án: phong cách M1 sang preset, câu trả lời theo mã câu hỏi', () => {
    const s = sample();
    const topic = { name: 'Quán cà phê', description: 'Web đặt món cho quán', source: { kind: 'knowledge' as const, system: 'Bán hàng' }, uiStyle: 'toi-gian' as const, autoUi: true };
    expect(projectInput(topic, s.confirmed)).toMatchObject({ stylePreset: 'minimal-dark', features: ['Đăng nhập', 'Đặt món'] });
    expect(answerMap(s.confirmed)).toEqual({ Q1: 'Không' });
  });
});
