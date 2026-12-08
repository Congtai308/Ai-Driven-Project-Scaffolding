import { describe, expect, it } from 'vitest';
import { businessChangeHint, businessTermsOf, changeTicketDetail } from './change-request.js';
import type { DomainModel } from './artifacts.js';

const domain = {
  roles: [{ code: 'ROLE-STAFF', name: 'Nhân viên quầy', kind: 'staff', description: '' }],
  entities: [
    {
      code: 'ENT-ORDER_ITEM', name: 'Dòng đơn', module: 'ordering', description: '',
      fields: [
        { name: 'size', label: 'Size', type: 'enum', required: true, unique: false, rule: 'CHAR(1), chỉ nhận S, M, L' },
        { name: 'soLuong', label: 'Số lượng', type: 'int', required: true, unique: false, rule: '1 đến 10' },
      ],
    },
  ],
  permissions: [],
  rules: [],
  states: [{ code: 'ST-ORDER', entity: 'ENT-ORDER', states: ['Chờ xác nhận', 'Đang pha'], transitions: [] }],
} as unknown as DomainModel;

describe('nhận ra yêu cầu đổi nghiệp vụ gõ ở M11 (SRS mục 2.2: sửa tại nguồn)', () => {
  const terms = businessTermsOf(domain);

  it('thêm/đổi giá trị, trường, vai trò, quy tắc của đề → đổi nghiệp vụ, kèm từ khớp', () => {
    expect(businessChangeHint('thêm size XL', terms)).toBe('Size');
    expect(businessChangeHint('Cho phép đặt tối đa 20 ly mỗi khung', terms)).not.toBeNull();
    expect(businessChangeHint('bỏ trạng thái Đang pha', terms)).not.toBeNull();
    expect(businessChangeHint('Thêm chức năng tích điểm', terms)).toBe('chức năng');
  });

  it('yêu cầu chỉ về giao diện → không hỏi lại', () => {
    expect(businessChangeHint('nút đặt món màu xanh, menu dạng danh sách', terms)).toBeNull();
    expect(businessChangeHint('đổi màu nền sang kem, chữ to hơn', terms)).toBeNull();
    expect(businessChangeHint('size chữ tiêu đề to hơn', terms)).toBeNull();
  });

  it('nội dung phiếu nói rõ người dùng đã xác nhận đổi so với tài liệu gốc', () => {
    expect(changeTicketDetail('thêm size XL')).toContain('"thêm size XL"');
    expect(changeTicketDetail('thêm size XL')).toContain('ưu tiên hơn tài liệu yêu cầu gốc');
  });
});
