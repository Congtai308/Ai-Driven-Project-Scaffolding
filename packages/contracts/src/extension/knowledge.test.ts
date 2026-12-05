import { describe, expect, it } from 'vitest';
import { BUILTIN_KNOWLEDGE, findKnowledge, KnowledgeFile, KnowledgeSystem, knowledgeId, mergeKnowledge } from './index.js';

const mine = (over: Partial<KnowledgeSystem> = {}): KnowledgeSystem => ({
  id: 'ban-hang-do-uong-cua-toi', name: 'Bán hàng đồ uống của tôi', copiedFrom: 'Bán hàng', features: ['Xem menu', 'Đặt món'], roles: [{ name: 'Khách', does: 'đặt món' }], nfr: [{ label: 'Số người dùng cùng lúc', value: '200' }], ...over,
});

describe('Bộ tri thức (M10)', () => {
  it('6 loại có sẵn hợp lệ, tên và mã không trùng, mỗi loại có chức năng bắt buộc, vai trò, yêu cầu phi chức năng', () => {
    expect(BUILTIN_KNOWLEDGE.length).toBe(6);
    for (const k of BUILTIN_KNOWLEDGE) {
      expect(KnowledgeSystem.parse(k)).toEqual(k);
      expect(k.features.length).toBeGreaterThanOrEqual(10);
      expect(k.roles.length).toBeGreaterThanOrEqual(2);
      expect(k.nfr.length).toBeGreaterThanOrEqual(3);
    }
    expect(new Set(BUILTIN_KNOWLEDGE.map((k) => k.name)).size).toBe(6);
    expect(new Set(BUILTIN_KNOWLEDGE.map((k) => k.id)).size).toBe(6);
  });

  it('kiểm cấu trúc trước khi lưu: chức năng trùng, rỗng, tên quá ngắn bị chặn; file trùng tên bị chặn', () => {
    expect(KnowledgeSystem.safeParse(mine({ features: ['Đặt món', 'đặt món'] })).success).toBe(false);
    expect(KnowledgeSystem.safeParse(mine({ features: [] })).success).toBe(false);
    expect(KnowledgeSystem.safeParse(mine({ name: 'A' })).success).toBe(false);
    expect(KnowledgeFile.safeParse({ schemaVersion: 1, systems: [mine(), mine({ id: 'khac' })] }).success).toBe(false);
    expect(KnowledgeFile.safeParse({ schemaVersion: 1, systems: [mine()] }).success).toBe(true);
  });

  it('mã từ tên (bỏ dấu, kebab); tìm theo tên trong có sẵn và của tôi', () => {
    expect(knowledgeId('Phòng khám nha khoa')).toBe('phong-kham-nha-khoa');
    expect(findKnowledge('Bán hàng', [])?.id).toBe('ban-hang');
    expect(findKnowledge('Bán hàng đồ uống của tôi', [mine()])?.copiedFrom).toBe('Bán hàng');
    expect(findKnowledge('Không có', [mine()])).toBeNull();
  });

  it('nhập file: loại trùng tên với có sẵn hoặc của tôi được đổi tên "(nhập 2)", mã không trùng', () => {
    const merged = mergeKnowledge([mine()], [mine(), mine({ id: 'ban-hang', name: 'Bán hàng' })]);
    expect(merged.map((k) => k.name)).toEqual(['Bán hàng đồ uống của tôi', 'Bán hàng đồ uống của tôi (nhập 2)', 'Bán hàng (nhập 2)']);
    expect(new Set(merged.map((k) => k.id)).size).toBe(3);
  });
});
