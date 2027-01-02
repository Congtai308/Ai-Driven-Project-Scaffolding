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
  it('các làn Agent gập khi mọi việc đã xong, đang chạy thì mở; thẻ Build đã xong còn hai dòng (S2-159)', () => {
    const task = (state: 'done' | 'running', agent: 'build') => ({ agent, step: 'build' as const, state, attempt: 1, level: 'normal' as const, durationMs: 60000, tokensIn: 0, tokensOut: 0, calls: 0, cacheHits: 0 });
    const done = renderTeam({ ...emptySnapshot(), status: 'done', tasks: { 'build-module:booking': task('done', 'build') } });
    expect(done).toContain('<details class="qfold" data-fold="lanes"><summary><b>Đội Agent</b><span class="chip ok">xong 1 việc</span></summary>');
    expect(done).toContain('<li class="part done" data-part="build-module:booking">');
    expect(done).not.toContain('fxbar ok');
    const live = renderTeam({ ...emptySnapshot(), status: 'running', tasks: { 'build-module:booking': task('running', 'build') } });
    expect(live).toContain('<details class="qfold" data-fold="lanes" open>');
  });
  it('việc đang làm lại hiện ở làn như Agent đang làm; không còn bảng việc cũ', () => {
    const s: TeamSnapshot = { ...emptySnapshot(), status: 'running', tasks: { 'design-menu': { agent: 'design', step: 'design', state: 'retrying', attempt: 2, level: 'fix-from-log', durationMs: 0, tokensIn: 0, tokensOut: 0, calls: 0, cacheHits: 0 } } };
    const html = renderTeam(s);
    // Bảng việc cũ đã bỏ (S2-86): việc làm lại hiện ở làn Kiến trúc như Agent đang làm.
    expect(html).not.toContain('data-task="design-menu"');
    expect(html).toMatch(/class="agent live[^"]*" data-agent="design"/);
  });
  it('G1 đạt hiện "G1 đạt"; tạm dừng vì phiếu hiện câu lý do; phiếu đóng không còn hiện (S2-159)', () => {
    const html = renderTeam({ ...emptySnapshot(), status: 'paused', pauseReason: 'tickets', gates: { G1: true, G2: false }, tickets: [ticket('Phiếu đã đóng', 'closed')] });
    expect(html).toContain('G1 đạt');
    expect(html).toContain('G2 trượt');
    expect(html).toContain('G3 chưa');
    expect(html).toContain('Còn phiếu nghiêm trọng sau khi hết vòng sửa, cần bạn quyết');
    expect(html).not.toContain('Phiếu đã đóng');
    expect(html).not.toContain('>Phiếu<');
  });
  it('hết hạn mức có hẹn tự chạy tiếp: hiện giờ (giờ máy) và nút Hủy tự chạy; không hẹn thì không có', () => {
    const at = '2026-12-05T06:40:00.000Z';
    const d = new Date(at);
    const hhmm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    const s = { ...emptySnapshot(), status: 'paused' as const, pauseReason: 'ai' as const, pauseDetail: 'Hết hạn mức', pauseResumeAt: at };
    const html = renderTeam(s, { autoResumeAt: at } as Parameters<typeof renderTeam>[1]);
    expect(html).toContain(`Tự chạy tiếp lúc ${hhmm}`);
    expect(html).toContain('data-action="run.cancelAutoResume"');
    expect(renderTeam(s, null)).not.toContain('run.cancelAutoResume');
  });
  it('tạm dừng vì AI hiện lý do và lời nhắn cần làm gì (đã escape)', () => {
    const html = renderTeam({ ...emptySnapshot(), status: 'paused', pauseReason: 'ai', pauseDetail: 'Chạy "claude" rồi gõ /login <ngay>' });
    expect(html).toContain('AI chưa dùng được');
    expect(html).toContain('Chạy &quot;claude&quot; rồi gõ /login &lt;ngay&gt;');
  });

  it('Tiến độ chức năng hiện tổng token, số lời gọi và tỉ lệ cache của lần chạy', () => {
    const task = { agent: 'spec', step: 'analyze', state: 'done', attempt: 1, level: 'normal', durationMs: 1200, tokensIn: 12500, tokensOut: 800, calls: 4, cacheHits: 1 } as const;
    const html = renderTeam({ ...emptySnapshot(), status: 'done', tasks: { spec: task }, tokens: 13300, tokensIn: 12500, tokensOut: 800, calls: 4, cacheHits: 1 });
    // Ô "Token lần chạy" của Tiến độ chức năng: tổng token, số lời gọi, tỉ lệ cache.
    expect(html).toContain('Token · chi phí');
    expect(html).toContain('4 lời gọi · cache 25%');
  });

  it('Agent giả không gọi AI: ô token ghi chưa gọi AI', () => {
    const task = { agent: 'spec', step: 'analyze', state: 'done', attempt: 1, level: 'normal', durationMs: 0, tokensIn: 0, tokensOut: 0, calls: 0, cacheHits: 0 } as const;
    const html = renderTeam({ ...emptySnapshot(), tasks: { spec: task } });
    expect(html).toContain('chưa gọi AI');
    expect(html).not.toContain('lời gọi ·');
  });

  it('màn chạy thử chưa chạy: chỉ có Chạy thử (Agent giả), không có Chạy tiếp hay Tạm dừng', () => {
    const html = renderTeam(emptySnapshot());
    expect(html).toContain('data-action="run.demo"');
    expect(html).not.toContain('data-action="run.resume"');
    expect(html).not.toContain('data-action="run.pause"');
  });
});

describe('nút Chạy/Tạm dừng đúng trạng thái', () => {
  const view = (over = {}) => ({ name: 'Quán', runMode: 'auto', ...over }) as unknown as Parameters<typeof renderTeam>[1];
  const task = { agent: 'spec', step: 'analyze', state: 'done', attempt: 1, level: 'normal', durationMs: 0, tokensIn: 0, tokensOut: 0, calls: 0, cacheHits: 0 } as TeamSnapshot['tasks'][string];
  const acts = (html: string) => [...html.matchAll(/<div class="acts">([\s\S]*?)<\/div>/g)].map((m) => m[1]).join('');
  const has = (html: string, a: string) => acts(html).includes(`data-action="${a}"`);

  it('đang chạy: chỉ có Tạm dừng, không có nút Chạy tiếp màu nhấn', () => {
    const html = renderTeam({ ...emptySnapshot(), status: 'running', tasks: { spec: task } }, view({ busy: { here: true, name: 'Quán' } }));
    expect(has(html, 'run.pause')).toBe(true);
    expect(has(html, 'run.resume')).toBe(false);
  });

  it('đã bấm Tạm dừng, đang chờ việc dở xong: có Chạy tiếp để hẹn; hẹn rồi thì có Tạm dừng để bỏ hẹn', () => {
    const html = renderTeam({ ...emptySnapshot(), status: 'running', stopping: true, tasks: { spec: task } }, view());
    expect(acts(html)).toMatch(/class="cta hdrun" data-action="run.resume"[^>]*>[\s\S]*?Chạy tiếp/);
    expect(acts(html)).not.toContain('disabled');
    expect(has(html, 'run.pause')).toBe(false);
    expect(html).toContain('Đang dừng</span>');
    expect(html).not.toContain('<kbd>Space</kbd>');
    const queued = renderTeam({ ...emptySnapshot(), status: 'running', stopping: true, resumeQueued: true, tasks: { spec: task } }, view());
    expect(has(queued, 'run.pause')).toBe(true);
    expect(has(queued, 'run.resume')).toBe(false);
    expect(queued).toContain('Đã hẹn chạy tiếp');
    // Dừng ngay có cả khi đang chạy lẫn đang chờ dừng; bấm rồi thì mất nút (L-47).
    expect(has(html, 'run.stop')).toBe(true);
    expect(has(renderTeam({ ...emptySnapshot(), status: 'running', stopping: true, halting: true, tasks: { spec: task } }, view()), 'run.stop')).toBe(false);
  });

  it('tạm dừng: nút Chạy tiếp màu nhấn thay chỗ Tạm dừng', () => {
    const html = renderTeam({ ...emptySnapshot(), status: 'paused', pauseReason: 'user', tasks: { spec: task } }, view());
    expect(acts(html)).toMatch(/class="cta hdrun" data-action="run.resume"[^>]*>[\s\S]*?Chạy tiếp/);
    expect(has(html, 'run.pause')).toBe(false);
  });

  it('dừng vì còn lỗi Build chưa sửa được (vd. test đúng mà code sai): hiện lỗi, nút "Sửa lỗi"', () => {
    const html = renderTeam({ ...emptySnapshot(), status: 'paused', pauseReason: 'fix', pauseDetail: 'còn 1/2 test nghiệm thu trượt (AT-R05-01)', tasks: { spec: task } }, view());
    expect(acts(html)).toMatch(/class="cta hdrun" data-action="run.resume"[^>]*>[\s\S]*?Sửa lỗi/);
    expect(html).toContain('AT-R05-01');
  });

  it('lỗi: nút "Chạy lại"', () => {
    const html = renderTeam({ ...emptySnapshot(), status: 'failed', tasks: { spec: task } }, view());
    expect(acts(html)).toMatch(/data-action="run.resume"[^>]*>[\s\S]*?Chạy lại/);
  });

  it('dự án thật chưa chạy lần nào: "Bắt đầu chạy"', () => {
    const html = renderTeam(emptySnapshot(), view());
    expect(acts(html)).toMatch(/data-action="run.resume"[^>]*>[\s\S]*?Bắt đầu chạy/);
    expect(has(html, 'run.pause')).toBe(false);
  });

  it('đã xong: không còn Chạy tiếp hay Tạm dừng', () => {
    const html = renderTeam({ ...emptySnapshot(), status: 'done', tasks: { spec: task } }, view());
    expect(has(html, 'run.resume')).toBe(false);
    expect(has(html, 'run.pause')).toBe(false);
  });

  it('chờ bạn ở M2 / M11: nút mở đúng màn thay cho Chạy tiếp (bấm Chạy tiếp chỉ dừng lại chỗ cũ)', () => {
    const m2 = renderTeam({ ...emptySnapshot(), status: 'paused', pauseReason: 'review', pauseScreen: 'M2', tasks: { spec: task } }, view());
    expect(acts(m2)).toContain('data-screen="M2"');
    expect(has(m2, 'run.resume')).toBe(false);
    const m11 = renderTeam({ ...emptySnapshot(), status: 'paused', pauseReason: 'review', pauseScreen: 'M11', tasks: { spec: task } }, view());
    expect(acts(m11)).toContain('data-screen="M11"');
    expect(has(m11, 'run.resume')).toBe(false);
  });

  it('đội Agent đang chạy dự án khác: không cho Chạy tiếp hay Tạm dừng ở đây, ghi rõ dự án đang chạy', () => {
    const html = renderTeam({ ...emptySnapshot(), status: 'running', tasks: { spec: task } }, view({ busy: { here: false, name: 'Tin <tức>' } }));
    expect(has(html, 'run.resume')).toBe(false);
    expect(has(html, 'run.pause')).toBe(false);
    expect(html).toContain('Đội Agent đang chạy dự án Tin &lt;tức&gt;');
  });
});

describe('renderTeam theo mockup M3', () => {
  const t = (agent: string, step: string, state: string, over = {}) => ({ agent, step, state, attempt: 1, level: 'normal', durationMs: 42_000, tokensIn: 1000, tokensOut: 200, calls: 1, cacheHits: 0, ...over }) as TeamSnapshot['tasks'][string];

  it('gộp việc theo Agent: avatar, @handle, dòng trạng thái, thanh tiến độ; nút chạy lại và log tắt kèm lý do', () => {
    const s: TeamSnapshot = { ...emptySnapshot(), status: 'running', tasks: { 'extract-P01': t('extract', 'analyze', 'skipped'), 'extract-P02': t('extract', 'analyze', 'done'), propose: t('spec', 'analyze', 'running', { attempt: 2, startedAt: '2026-12-07T06:00:00.000Z' }) } };
    const html = renderTeam(s);
    expect(html.match(/<li class="agent[ "]/g)).toHaveLength(2);
    // Agent đang làm: viền nhấn, chấm "Đang làm", thanh chạy sọc, đồng hồ trực tiếp theo giờ bắt đầu.
    expect(html).toMatch(/<li class="agent live[^"]*" data-agent="spec"/);
    expect(html).toMatch(/<li class="agent live fx-breath" data-agent="spec"[\s\S]*?class="fxbar"/);
    expect(html).toContain('data-since="2026-12-07T06:00:00.000Z"');
    expect(html).toMatch(/data-agent="extract"[\s\S]*Xong · 2 việc · 1 đã có, bỏ qua/);
    expect(html).toMatch(/data-agent="spec"[\s\S]*Đang làm <code>propose<\/code> · lần 2/);
    expect(html).toContain('@spec');
    expect(html).toContain('class="av-badge work"');
    expect(html).toMatch(/disabled title="Chưa có: chạy lại riêng một Agent"/);
    expect(html).not.toContain('style=');
  });

  it('token cả dự án: chân làn Build ghi token cả dự án; bỏ khung Chi phí lần chạy (bản vẽ v4 không có)', () => {
    const s: TeamSnapshot = { ...emptySnapshot(), status: 'running', tasks: { 'build-module:orders': t('build', 'build', 'running') } };
    const usage = { tokensIn: 1_500_000, tokensOut: 200_000, byAgent: [{ agent: 'build', tokensIn: 1_200_000, tokensOut: 150_000, calls: 5 }, { agent: 'ux', tokensIn: 300_000, tokensOut: 50_000, calls: 3 }] };
    const html = renderTeam(s, { name: 'Quán', runMode: 'auto', usage } as unknown as Parameters<typeof renderTeam>[1]);
    expect(html).not.toContain('Chi phí lần chạy');
    expect(html).toContain('1,4 triệu token cả dự án');
    expect(html).not.toContain('style=');
  });

  it('thanh 4 bước có cổng chính; ô của bước Build ghi "chưa có"; Vừa xong theo tên Agent', () => {
    const s: TeamSnapshot = {
      ...emptySnapshot(), status: 'running', gates: { G1: true }, steps: { analyze: 'done', design: 'running', scaffold: 'pending', build: 'pending' },
      recent: [{ at: '2026-12-05T07:00:00.000Z', kind: 'done', agent: 'domain', taskId: 'domain', detail: '' }],
    };
    const html = renderTeam(s);
    // Tên ngắn như bản vẽ, tên đầy đủ ở title.
    expect(html).toMatch(/<ol class="ribbon"[\s\S]*?title="Phân tích yêu cầu">Phân tích<\/b>[\s\S]*?G1 đạt/);
    expect(html).toContain('G4 chưa');
    expect(html).not.toContain('Vừa xong');
    expect(html).toContain('data-action="run.pause"');
  });

  it('chờ duyệt kiến trúc (M3d): các mẫu chấm điểm, Kiến trúc đã chọn, nút Duyệt và chạy tiếp; ô hỏi lại tắt (chưa có)', () => {
    const architecture = {
      pattern: 'modular-monolith', scores: [{ pattern: 'modular-monolith', score: 2, reasons: ['mỗi module một thư mục'] }, { pattern: 'mvc-layered', score: 1, reasons: ['ít module'] }],
      modules: [{ id: 'menu', name: 'Xem menu', requirements: ['R01'], entities: ['ENT-01'], dependsOn: [] }], roadmap: [], contractHash: '8a3b59c306f33ab0',
    };
    const s = { ...emptySnapshot(), status: 'paused' as const, pauseReason: 'review' as const, pauseScreen: 'M3' };
    const html = renderTeam(s, { name: 'Quán <cà phê>', runMode: 'review', architecture } as unknown as Parameters<typeof renderTeam>[1]);
    expect(html).toContain('Quán &lt;cà phê&gt;');
    expect(html).toContain('Chờ bạn duyệt');
    expect(html).toContain('data-action="design.approve"');
    expect(html).toContain('Kiến trúc đã chọn');
    expect(html).toMatch(/class="option on"[\s\S]*Modular monolith/);
    expect(html).toMatch(/<input type="text" disabled/);
    expect(html).toContain('8a3b…ab0');
    // Mẫu chưa chọn có nút đổi; mẫu đang chọn thì không.
    expect(html).toContain('data-action="design.choosePattern" data-pattern="mvc-layered"');
    expect(html).not.toContain('data-pattern="modular-monolith"');
  });
});

describe('renderTeam: tạm dừng không phải chờ duyệt (L-26)', () => {
  const architecture = { pattern: 'modular-monolith', scores: [{ pattern: 'modular-monolith', score: 2, reasons: ['x'] }], modules: [], roadmap: [], contractHash: '8a3b59c306f33ab0' };
  const view = { name: 'WEB Tin Tức', runMode: 'review', architecture } as unknown as Parameters<typeof renderTeam>[1];
  const done = { agent: 'orchestrator' as const, step: 'design' as const, state: 'skipped' as const, attempt: 0, level: 'normal' as const, durationMs: 0, tokensIn: 0, tokensOut: 0, calls: 0, cacheHits: 0 };

  it('cổng 4000 bận (bản cũ ghi "review"): thiết kế đã duyệt thì không hiện nút duyệt, hiện lý do thật và Chạy tiếp', () => {
    const s = { ...emptySnapshot(), status: 'paused' as const, pauseReason: 'review' as const, pauseScreen: 'M3', pauseDetail: 'Cổng 4000 đang bận', tasks: { 'approve-design': done } };
    const html = renderTeam(s, view);
    expect(html).not.toContain('data-action="design.approve"');
    expect(html).toContain('Cổng 4000 đang bận');
    expect(html).toContain('data-action="run.resume"');
  });

  it('máy chưa sẵn sàng (env): nhãn "Máy chưa sẵn sàng", lý do, nút Chạy tiếp', () => {
    const s = { ...emptySnapshot(), status: 'paused' as const, pauseReason: 'env' as const, pauseDetail: 'Docker chưa chạy', tasks: { 'approve-design': done } };
    const html = renderTeam(s, view);
    expect(html).toContain('Máy chưa sẵn sàng');
    expect(html).toContain('Docker chưa chạy');
    expect(html).not.toContain('data-action="design.approve"');
    expect(html).toContain('data-action="run.resume"');
  });
});

describe('renderTeam: bước build', () => {
  it('dòng việc build hiện tiến độ (nhánh, vòng sửa, đang ghép), có thoát HTML', () => {
    const s: TeamSnapshot = { ...emptySnapshot(), status: 'running', tasks: { 'build-module:orders': { agent: 'build', step: 'build', state: 'running', attempt: 1, level: 'normal', durationMs: 0, tokensIn: 0, tokensOut: 0, calls: 0, cacheHits: 0, note: 'mod/orders · <đang ghép>' } } };
    const html = renderTeam(s);
    expect(html).toContain('mod/orders · &lt;đang ghép&gt;');
  });
  it('chưa chạy lần nào: hiện sẵn đội 12 Agent theo 4 bước, trạng thái Sẵn sàng (mockup v2)', () => {
    const html = renderTeam(emptySnapshot());
    expect(html.match(/class="agent ready"/g)).toHaveLength(12);
    expect(html.match(/>Sẵn sàng</g)).toHaveLength(12);
    for (const a of ['extract', 'critic', 'arch', 'ux', 'scaffold', 'fix', 'orchestrator', 'build']) expect(html).toContain(`data-agent="${a}"`);
    expect(html).toContain('12 Agent · sẵn sàng');
  });
});

describe('M3 Dòng chảy (bản 4)', () => {
  const t = (agent: string, step: string, state: string, over = {}) => ({ agent, step, state, attempt: 1, level: 'normal', durationMs: 60_000, tokensIn: 1000, tokensOut: 200, calls: 1, cacheHits: 0, ...over }) as TeamSnapshot['tasks'][string];
  const building: TeamSnapshot = {
    ...emptySnapshot(), status: 'running', gates: { G1: true, G2: true, G3: true }, steps: { analyze: 'done', design: 'done', scaffold: 'done', build: 'running' },
    tasks: {
      spec: t('spec', 'analyze', 'done'), arch: t('arch', 'design', 'done'), scaffold: t('scaffold', 'scaffold', 'done', { tokensIn: 0, tokensOut: 0 }),
      'build-foundation': t('build', 'build', 'done', { durationMs: 120_000 }),
      'build-module:orders': t('build', 'build', 'running', { note: 'sửa <b>orders</b>.service.ts', startedAt: '2026-12-11T10:00:00.000Z' }),
      'build-module:reports': t('build', 'build', 'waiting'),
    },
  };
  it('ruy băng: cổng từng trạm, đường chảy khi đang chạy, tạm dừng thì không có hiệu ứng', () => {
    const html = renderTeam(building);
    expect(html).toMatch(/<ol class="ribbon"[\s\S]*?G1 đạt[\s\S]*?G3 đạt[\s\S]*?<\/ol>/);
    expect(html).toContain('fx-flow');
    const paused = renderTeam({ ...building, status: 'paused', pauseReason: 'user' });
    expect(paused).not.toContain('fx-');
  });
  it('làn: Agent xong gọn có ✓; làn Build là thẻ từng phần', () => {
    const html = renderTeam(building);
    expect(html).toMatch(/<section class="lane[^"]*"[\s\S]*?<li class="agent done" data-agent="spec"[^>]*>[\s\S]*?✓/);
    expect(html).toMatch(/<li class="part live fx-breath[^"]*"[^>]*>[\s\S]*?orders/);
    expect(html).toMatch(/<li class="part done"[^>]*>[\s\S]*?Nền tảng/);
    expect(html).toMatch(/<li class="part wait"[^>]*>[\s\S]*?reports/);
  });
  it('bảng soi: việc đang chạy, thoát HTML trong ghi chú, con trỏ nhấp nháy', () => {
    const html = renderTeam(building);
    // Phần build: bảng soi ghi tên module và @build (bản vẽ v4), không ghi mã việc.
    expect(html).toMatch(/class="box inspector"[\s\S]*?<b>orders<\/b>[\s\S]*?@build[\s\S]*?sửa &lt;b&gt;orders&lt;\/b&gt;\.service\.ts/);
    expect(html).toContain('fx-caret');
    expect(html).toContain('class="glow fx-ring"');
    const idle = renderTeam({ ...building, tasks: { ...building.tasks, 'build-module:orders': t('build', 'build', 'done') } });
    expect(idle).toMatch(/class="box inspector"[\s\S]*?<b>orders<\/b>/);
    expect(idle).not.toContain('class="glow');
  });
  it('dock: thời gian còn lại chỉ khi có phần build xong; đồ thị cần ≥ 3 điểm', () => {
    expect(renderTeam(building, null, [10, 20, 30])).toMatch(/class="dock"[\s\S]*?xong sau[\s\S]*?<polyline/);
    expect(renderTeam(building, null, [10, 20])).not.toContain('<polyline');
    const noneDone = { ...building, tasks: { 'build-module:orders': building.tasks['build-module:orders']! } };
    expect(renderTeam(noneDone)).not.toContain('xong sau');
  });
  it('chưa chạy: không ruy băng chạy, vẫn danh sách Agent sẵn sàng', () => {
    const html = renderTeam(emptySnapshot());
    expect(html).not.toContain('fx-');
    expect(html).toContain('Sẵn sàng');
  });
});

describe('M3 giống bản vẽ v4: chưa chạy đồng bộ Dòng chảy', () => {
  it('chưa chạy: 4 làn thẻ Sẵn sàng (không còn nhóm gập), bảng soi chờ, không hàng cổng riêng, không hiệu ứng', () => {
    const html = renderTeam(emptySnapshot());
    expect(html).toContain('<div class="lanes ready">');
    expect(html.match(/<section class="lane[^"]*"/g)).toHaveLength(4);
    expect(html).toMatch(/<li class="agent ready" data-agent="spec">[\s\S]*?Sẵn sàng/);
    expect(html).not.toContain('class="grpbox"');
    expect(html).not.toContain('<p class="gates"');
    expect(html).toMatch(/class="box inspector idle"[\s\S]*?Chưa chạy/);
    expect(html).not.toContain('fx-');
  });
  it('đang chạy: hàng số liệu dưới tiêu đề, làn nằm trong khối flowlanes (không bọc box Đội Agent)', () => {
    const t1 = { agent: 'spec', step: 'analyze', state: 'running', attempt: 1, level: 'normal', durationMs: 0, tokensIn: 1000, tokensOut: 200, calls: 1, cacheHits: 0, startedAt: '2026-12-11T10:00:00.000Z' } as TeamSnapshot['tasks'][string];
    const html = renderTeam({ ...emptySnapshot(), status: 'running', startedAt: '2026-12-11T10:00:00.000Z', tokensIn: 1000, tokensOut: 200, tasks: { propose: t1 } });
    expect(html).toMatch(/<div class="meta4">[\s\S]*?token[\s\S]*?0\/1[\s\S]*?task/);
    expect(html).toContain('<section class="flowlanes">');
  });
});

describe('M3 giống bản vẽ v4', () => {
  const t = (agent: string, step: string, state: string, more: Record<string, unknown> = {}) => ({ agent, step, state, attempt: 1, level: 'L0', durationMs: 60_000, tokensIn: 100, tokensOut: 10, calls: 1, cacheHits: 0, ...more }) as never;
  const s: TeamSnapshot = {
    ...emptySnapshot(), status: 'running', gates: { G1: true, G2: true, G3: true }, steps: { analyze: 'done', design: 'done', scaffold: 'done', build: 'running' },
    tasks: { 'build-foundation': t('build', 'build', 'done'), 'build-module:orders': t('build', 'build', 'running'), 'build-module:reports': t('build', 'build', 'waiting'), 'build-integration': t('build', 'build', 'waiting') },
  };
  const part = (p: string, tasks: string[], commit: string) => ({ part: p, tasks, commit, rounds: 0, g4: { passed: true }, mode: 'parallel', branch: null, reverted: [], assumptions: [], tokensIn: 0, tokensOut: 0, cacheReadTokens: 0, freshSessions: 0 });
  const view = { name: 'Quán', runMode: 'auto', scaffold: {}, review: { score: 94.4, byCriterion: {}, findings: [], issues: [], ticketsOpened: 0 }, options: { runMode: 'auto', workers: 3, buildAfterScaffold: false }, build: { request: { mode: 'parallel' }, workers: 3, parts: [part('_foundation', ['T01', 'T02', 'T03'], 'b1d276c9'), part('orders', ['T05'], '89356b4a')] } } as unknown as Parameters<typeof renderTeam>[1];
  it('nhãn Đang build · 3 worker có chấm nhịp; G1 ghi điểm, G4 ghi số phần xong; nút thư mục; không còn Chạy thử khi đã có lần chạy', () => {
    const html = renderTeam(s, view);
    expect(html).toContain('<span class="livep"><i class="fx-pulse" aria-hidden="true"></i>Đang build · 3 worker</span>');
    expect(html).toContain('>G1 94<');
    expect(html).toContain('>G4 1/4<');
    expect(html).toContain('data-action="result.folder"');
    expect(html).not.toContain('data-action="run.demo"');
  });
  it('thẻ phần build ghi mã task, phần xong ghi G4 đạt và commit; bảng soi ghi @build · mã task · worktree riêng', () => {
    const html = renderTeam(s, view);
    expect(html).toMatch(/data-part="build-foundation">[\s\S]*?T01–T03[\s\S]*?✓ G4 đạt · b1d276c</);
    expect(html).toMatch(/class="box inspector"[\s\S]*?<b>orders<\/b><div class="small muted">@build · T05 · worktree riêng/);
  });
  it('dock: phím Space khi đang chạy; Mở web sáng khi build xong, tắt kèm lý do khi chưa', () => {
    expect(renderTeam(s, view)).toMatch(/<kbd>Space<\/kbd>[\s\S]*?disabled title="Sáng lên khi build xong"[^>]*>[\s\S]*?Mở web/);
    const done = renderTeam({ ...s, status: 'done', steps: { ...s.steps, build: 'done' } }, view);
    expect(done).toContain('data-action="build.openWebsite"');
    expect(done).not.toContain('<kbd>Space</kbd>');
  });
});

describe('renderTeam: yêu cầu bổ sung sau khi xong 4 bước (S2-75)', () => {
  const view = { name: 'Tin tức', runMode: 'auto', done4: true, changes: [] } as unknown as Parameters<typeof renderTeam>[1];
  it('đã xong và không chạy: có ô gửi yêu cầu bổ sung; đang chạy thì không', () => {
    expect(renderTeam({ ...emptySnapshot(), status: 'done' }, view)).toContain('data-action="change.submit"');
    expect(renderTeam({ ...emptySnapshot(), status: 'running' }, view)).not.toContain('data-action="change.submit"');
  });
});
