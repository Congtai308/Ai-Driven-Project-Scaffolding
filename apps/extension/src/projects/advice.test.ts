import type { AiRunConfig, ProjectView } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import { adviceInput, askAdvice } from './advice.js';

const view = {
  name: 'Nha khoa', reqs: [{ id: 'R01', title: 'Đặt lịch', module: 'booking' }], architecture: { pattern: 'mvc', modules: [{ id: 'booking' }] },
  build: { parts: [{ part: '_integration', g4: { passed: false } }, { part: 'booking', g4: { passed: true } }] },
  scaffold: { validator: { issues: ['thiếu chỉ mục'] } },
} as unknown as ProjectView;
const ai = { mode: 'subscription', models: { critic: 'claude-sonnet-5-6' }, cacheDir: '' } as unknown as AiRunConfig;
const reply = (text: string) => () => ({ name: 'mock', model: 'm', complete: async () => ({ text, inputTokens: 100, outputTokens: 20 }) }) as never;

describe('tư vấn nâng cấp (S2-121)', () => {
  it('chỉ gửi chức năng đang có, module và phần còn tồn', () => {
    expect(adviceInput(view)).toEqual({ duAn: 'Nha khoa', kienTruc: 'mvc', chucNang: ['booking: Đặt lịch'], chuaDatG4: ['_integration'], ghiChuValidator: ['thiếu chỉ mục'] });
  });

  it('nhận JSON trong khối ```, số mục tùy Agent, chặn ở 20, ghi token', async () => {
    const items = Array.from({ length: 25 }, (_, i) => ({ title: `T${i}`, detail: 'd' }));
    const got = await askAdvice(ai, view, reply('```json\n' + JSON.stringify({ upgrades: items, watch: items.slice(0, 1) }) + '\n```'));
    expect([got.upgrades.length, got.watch.length, got.tokens]).toEqual([20, 1, 120]);
  });

  it('trả lời không đúng dạng thì báo lỗi đọc được', async () => {
    await expect(askAdvice(ai, view, reply('xin lỗi'))).rejects.toThrow('không đúng dạng');
  });
});
