import { MODEL_PRESETS } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import { readAiConfig, type SettingsReader } from './ai-config.js';

/** Settings giả: user = giá trị người dùng tự đặt; còn lại lấy mặc định. */
function settings(user: Record<string, unknown> = {}): SettingsReader {
  return {
    get: <T>(key: string) => user[key] as T | undefined,
    isSet: (key) => key in user,
  };
}

describe('readAiConfig', () => {
  it('mặc định: gói Claude, gói Cân bằng, cache ở globalStorage', () => {
    const r = readAiConfig(settings(), undefined, 'C:/g/llm-cache');
    expect(r.errors).toEqual([]);
    expect(r.ai).toEqual({ mode: 'subscription', models: MODEL_PRESETS.balanced, cacheDir: 'C:/g/llm-cache' });
  });

  it('gói Tiết kiệm + model tự đặt cho Build thắng gói', () => {
    const r = readAiConfig(settings({ 'models.preset': 'saving', 'models.build': 'claude-opus-5-5' }), undefined, 'C:/c');
    expect(r.ai?.models.spec).toBe('claude-haiku-5-5');
    expect(r.ai?.models.build).toBe('claude-opus-5-5');
  });

  it('chế độ apiKey: có key thì gửi kèm; gói Claude thì không gửi key dù có lưu', () => {
    expect(readAiConfig(settings({ 'ai.mode': 'apiKey' }), 'sk-x', 'C:/c').ai?.apiKey).toBe('sk-x');
    expect(readAiConfig(settings(), 'sk-x', 'C:/c').ai?.apiKey).toBeUndefined();
  });

  it('chế độ apiKey thiếu key → lỗi, không có cấu hình để chạy', () => {
    const r = readAiConfig(settings({ 'ai.mode': 'apiKey' }), undefined, 'C:/c');
    expect(r.ai).toBeUndefined();
    expect(r.errors[0]).toMatch(/AIPSO: Đặt API key/);
  });

  it('model không có trong bảng năng lực → lỗi, không tự đổi model', () => {
    const r = readAiConfig(settings({ 'models.spec': 'claude-sonnet-4' }), undefined, 'C:/c');
    expect(r.ai).toBeUndefined();
    expect(r.errors.join()).toMatch(/claude-sonnet-4/);
  });

  it('Phản biện trùng model Spec → chỉ cảnh báo, vẫn chạy được', () => {
    const r = readAiConfig(settings({ 'models.critic': 'claude-sonnet-5-5' }), undefined, 'C:/c');
    expect(r.ai).toBeDefined();
    expect(r.warnings).toHaveLength(1);
  });
});
