import { readFileSync } from 'node:fs';
import type { ProjectView } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import { renderAsk } from './m2-view.js';
import { renderAdvice } from './result-view.js';

const q = (id: string) => ({ id, question: 'Câu?', kind: 'single', options: ['a', 'b'], suggested: 'a', impact: 'high', sources: [], unit: '', note: '' });
const view = { proposal: { data: { questions: [q('Q1'), q('Q2'), q('Q3')] } }, followups: null, coverage: null } as unknown as ProjectView;

describe('nút Dùng đề xuất cho tất cả (S2-121)', () => {
  it('bấm rồi thì mọi chấm đánh dấu xong, nút đổi chữ và có lời nhắc', () => {
    expect(renderAsk(view, {}, 0)).toContain('>Dùng đề xuất cho tất cả</button>');
    const html = renderAsk(view, {}, 0, true);
    expect(html).toContain('disabled>✓ Đã dùng đề xuất</button>');
    expect(html.match(/qdot ok/g)).toHaveLength(2);
    expect(html).toContain('Đã chọn đề xuất cho cả 3 câu');
  });
});

describe('gợi ý nâng cấp (S2-121)', () => {
  const advice = { upgrades: [{ title: 'Nhắc lịch', detail: 'Giảm bỏ hẹn', request: 'Thêm nhắc lịch trước 1 ngày' }], watch: [], tokens: 10 };
  it('dự án xong 4 bước thì có nút đưa câu yêu cầu viết sẵn vào ô bổ sung', () => {
    expect(renderAdvice({ advice, done4: true } as unknown as ProjectView)).toContain('data-advice="Thêm nhắc lịch trước 1 ngày"');
    expect(renderAdvice({ advice, done4: false } as unknown as ProjectView)).not.toContain('data-advice=');
  });
});

describe('gợi ý nâng cấp gập được (S2-159)', () => {
  it('đóng sẵn, tiêu đề ghi số mục', () => {
    const one = { title: 'A', detail: 'B' };
    const h = renderAdvice({ advice: { upgrades: [one, one], watch: [one], tokens: 1 }, done4: true } as unknown as ProjectView);
    expect(h).toContain('<details class="qfold" data-fold="advice"><summary><b>Gợi ý nâng cấp</b><span class="chip">3 gợi ý</span></summary>');
  });
});

describe('gợi ý nâng cấp rõ thành phần (S2-148)', () => {
  const item = (title: string) => ({ title, detail: `Chi tiết ${title}` });
  it('hai cột, mỗi gợi ý một thẻ hiện sẵn giải thích; vẫn xin lại và mở bản chữ được', () => {
    const h = renderAdvice({ advice: { upgrades: [item('A'), item('B')], watch: [item('C')], tokens: 10 }, done4: true } as unknown as ProjectView);
    expect(h.match(/<li>/g)).toHaveLength(3);
    expect(h).toContain('<p>Chi tiết C</p>');
    expect(h).toContain('<div class="adv-cols">');
    expect(h).toContain('data-action="result.advice"');
    expect(h).toContain('data-action="result.adviceDoc"');
  });
});

describe('CSS độ bao phủ (S2-121)', () => {
  it('nút trong ô khía cạnh xếp dọc như ô thường', () => {
    expect(readFileSync(new URL('./style.css', import.meta.url), 'utf8')).toContain('.asp > a, .asp > button.link, .asp { display: flex; flex-direction: column;');
  });
});
