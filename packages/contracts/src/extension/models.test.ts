import { describe, expect, it } from 'vitest';
import { checkModels, LLM_AGENTS, LLM_MODELS, MODEL_PRESETS, resolveModels, strongerModel } from './models.js';

describe('bảng năng lực model', () => {
  it('chỉ gồm ID chính xác, không hậu tố ngày', () => {
    for (const m of LLM_MODELS) expect(m.id).toMatch(/^claude-[a-z]+-\d+(-\d+)?$/);
  });

  it('mỗi gói nhanh có model cho đủ Agent dùng AI, và model đều có trong bảng', () => {
    for (const p of Object.values(MODEL_PRESETS)) {
      expect(Object.keys(p).sort()).toEqual([...LLM_AGENTS].sort());
      expect(checkModels(p).filter((i) => i.level === 'error')).toEqual([]);
    }
  });

  it('gói Cân bằng: Opus cho Kiến trúc và Phản biện', () => {
    expect(MODEL_PRESETS.balanced.arch).toBe('claude-opus-5-5');
    expect(MODEL_PRESETS.balanced.critic).toBe('claude-opus-5-5');
    expect(MODEL_PRESETS.balanced.spec).toBe('claude-sonnet-5-5');
  });

  it('model tự đặt trong Settings thắng gói nhanh', () => {
    const m = resolveModels('saving', { build: 'claude-opus-5-5' });
    expect(m.build).toBe('claude-opus-5-5');
    expect(m.spec).toBe(MODEL_PRESETS.saving.spec);
  });

  it('model không có trong bảng là lỗi, nêu tên Agent', () => {
    const issues = checkModels({ ...MODEL_PRESETS.balanced, spec: 'gpt-x' });
    expect(issues).toContainEqual(expect.objectContaining({ agent: 'spec', level: 'error' }));
  });

  it('Phản biện trùng model với Spec chỉ cảnh báo', () => {
    const issues = checkModels({ ...MODEL_PRESETS.balanced, critic: 'claude-sonnet-5-5' });
    expect(issues).toEqual([expect.objectContaining({ agent: 'critic', level: 'warning' })]);
  });

  it('model mạnh hơn là cấp kế tiếp; cấp cao nhất thì null', () => {
    expect(strongerModel('claude-haiku-5-5')).toBe('claude-sonnet-5-5');
    expect(strongerModel('claude-sonnet-5-5')).toBe('claude-opus-5-5');
    expect(strongerModel('claude-opus-5-5')).toBe('claude-fable-5-2');
    expect(strongerModel('claude-fable-5-2')).toBeNull();
    expect(strongerModel('khong-co')).toBeNull();
  });
});
