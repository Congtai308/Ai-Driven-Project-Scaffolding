import type { AiStatus } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import { renderAi } from './ai-view.js';

const agent = (a: string, model: string, over: Partial<AiStatus['agents'][number]> = {}) =>
  ({ agent: a, model, source: 'preset', level: 'ok', message: null, ...over }) as AiStatus['agents'][number];
const base: AiStatus = {
  mode: 'subscription',
  preset: 'balanced',
  apiKeySet: false,
  agents: [agent('extract', 'claude-haiku-5-5'), agent('critic', 'claude-opus-5-5')],
  errors: [],
  probe: null,
};

describe('renderAi', () => {
  it('hiện nguồn AI, gói nhanh, model từng Agent bằng tên tiếng Việt, nút thử kết nối', () => {
    const html = renderAi(base);
    expect(html).toContain('Gói Claude trên máy');
    expect(html).toContain('Cân bằng');
    expect(html).toContain('<th scope="row">Trích xuất</th><td><code>claude-haiku-5-5</code></td>');
    expect(html).toContain('data-action="ai.probe"');
    expect(html).toContain('Chưa thử kết nối');
  });

  it('model tự đặt ghi "Tự đặt"; model lỗi hiện chip lỗi kèm lý do đã escape; có lỗi thì báo không chạy được', () => {
    const html = renderAi({ ...base, agents: [agent('spec', 'gpt-<x>', { source: 'settings', level: 'error', message: 'Model "gpt-<x>" không có' })], errors: ['Model "gpt-<x>" không có'] });
    expect(html).toContain('Tự đặt');
    expect(html).toContain('<span class="chip missing">Lỗi</span>');
    expect(html).toContain('gpt-&lt;x&gt;');
    expect(html).not.toContain('gpt-<x>');
    expect(html).toContain('Đội Agent chưa chạy được');
  });

  it('chế độ API key: báo đã có key hay chưa (không hiện key)', () => {
    expect(renderAi({ ...base, mode: 'apiKey', apiKeySet: true })).toContain('API key Anthropic · đã lưu key');
    expect(renderAi({ ...base, mode: 'apiKey', apiKeySet: false })).toContain('chưa có key');
  });

  it('lần thử: đang thử khóa nút; đạt hiện model, thời gian, token; lỗi hiện lời nhắn', () => {
    expect(renderAi({ ...base, probe: { state: 'running', model: 'claude-haiku-5-5' } })).toMatch(/data-action="ai\.probe" disabled/);
    const ok = renderAi({ ...base, probe: { state: 'ok', model: 'claude-haiku-5-5', provider: 'claude-code', tokensIn: 666, tokensOut: 4, durationMs: 3585, reply: 'OK', at: '2026-12-04T01:00:00.000Z' } });
    expect(ok).toContain('Kết nối được');
    expect(ok).toContain('claude-haiku-5-5 · 3,6 giây · 666 token vào · 4 token ra');
    const err = renderAi({ ...base, probe: { state: 'error', message: 'Claude Code chưa đăng nhập', at: '2026-12-04T01:00:00.000Z' } });
    expect(err).toContain('Chưa kết nối được');
    expect(err).toContain('Claude Code chưa đăng nhập');
  });

  it('chưa có trạng thái → đang tải', () => {
    expect(renderAi(null)).toContain('Đang đọc cấu hình AI');
  });
});
