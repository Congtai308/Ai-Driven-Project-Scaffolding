import { emptySnapshot, STEP_LABEL, type TeamSnapshot } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import { renderTeam, STEP_NAMES } from './team-view.js';

const ticket = (title: string, status: 'open' | 'closed') => ({
  id: 'T-001', scope: 'agent', fromAgent: 'critic', toAgent: 'spec', fromModule: null, toModule: null, artifact: 'spec',
  severity: 'major', title, detail: '', status, round: 1, createdAt: '2026-12-03T00:00:00.000Z', closedAt: null,
}) as TeamSnapshot['tickets'][number];

describe('renderTeam', () => {
  it('nhãn bước khớp STEP_LABEL', () => {
    expect(STEP_NAMES).toEqual(STEP_LABEL);
  });
  it('escape tiêu đề phiếu có <script>', () => {
    const html = renderTeam({ ...emptySnapshot(), tickets: [ticket('<script>alert(1)</script> & "x"', 'open')] });
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;x&quot;');
    expect(html).toContain('Đang mở');
  });
  it('hiện "Làm lại" và nấc fix-from-log cho việc retrying', () => {
    const s: TeamSnapshot = { ...emptySnapshot(), status: 'running', tasks: { 'design-menu': { agent: 'design', step: 'design', state: 'retrying', attempt: 2, level: 'fix-from-log', durationMs: 0 } } };
    const html = renderTeam(s);
    expect(html).toContain('data-task="design-menu"');
    expect(html).toContain('Làm lại');
    expect(html).toContain('fix-from-log');
  });
  it('G1 đạt hiện "G1 đạt"; tạm dừng vì phiếu hiện câu lý do; phiếu đóng hiện "Đã sửa"', () => {
    const html = renderTeam({ ...emptySnapshot(), status: 'paused', pauseReason: 'tickets', gates: { G1: true, G2: false }, tickets: [ticket('R07', 'closed')] });
    expect(html).toContain('G1 đạt');
    expect(html).toContain('G2 trượt');
    expect(html).toContain('G3 chưa');
    expect(html).toContain('Còn phiếu nghiêm trọng sau 2 vòng, cần bạn quyết');
    expect(html).toContain('Đã sửa');
  });
  it('tạm dừng vì AI hiện lý do và lời nhắn cần làm gì (đã escape)', () => {
    const html = renderTeam({ ...emptySnapshot(), status: 'paused', pauseReason: 'ai', pauseDetail: 'Chạy "claude" rồi gõ /login <ngay>' });
    expect(html).toContain('AI chưa dùng được');
    expect(html).toContain('Chạy &quot;claude&quot; rồi gõ /login &lt;ngay&gt;');
  });

  it('có các nút gửi run.demo, run.pause, run.resume', () => {
    const html = renderTeam(emptySnapshot());
    for (const a of ['run.demo', 'run.pause', 'run.resume']) expect(html).toContain(`data-action="${a}"`);
  });
});
