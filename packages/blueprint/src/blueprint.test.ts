import { describe, expect, it } from 'vitest';
import { assembleBlueprint, ecommerceFixture } from './index';

describe('fixture ecommerce', () => {
  const bp = assembleBlueprint({ ...ecommerceFixture, answers: {}, packVersion: '0.1.0' });

  it('khóa stack S1', () => {
    expect(bp.stack).toMatchObject({ packId: 'react-nestjs-postgres', locked: true });
  });

  it('đủ 41 yêu cầu và có test cho mỗi yêu cầu', () => {
    expect(bp.requirements).toHaveLength(41);
    for (const r of bp.requirements) {
      expect(bp.tests.some((t) => t.scope === r.id)).toBe(true);
    }
  });

  it('id test không trùng', () => {
    const ids = bp.tests.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('câu hỏi làm rõ lấy mặc định khi không trả lời', () => {
    expect(bp.clarifications.every((c) => c.answer === c.default)).toBe(true);
  });
});
