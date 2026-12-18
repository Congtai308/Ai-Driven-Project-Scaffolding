import { emptySnapshot, type BuildPartResult, type ProjectView, type TaskView, type TeamSnapshot } from '@aipco/contracts';
import { beforeEach, describe, expect, it } from 'vitest';
import { featureRows, fpUi, renderFpBody, renderProgress, pctTxt, runCostText, runCostUsd, runFreshTokens, vnd } from './feature-progress.js';

const t = (agent: string, step: string, state: TaskView['state'], extra: Partial<TaskView> = {}): TaskView =>
  ({ agent, step, state, attempt: 1, level: 'L0', durationMs: 60_000, tokensIn: 0, tokensOut: 0, calls: 0, cacheHits: 0, ...extra }) as TaskView;
const done = (agent: string, step: string) => t(agent, step, 'done');
const ANALYSIS = { spec: done('spec', 'analyze'), domain: done('domain', 'analyze'), accept: done('accept', 'analyze'), arch: done('arch', 'design'), design: done('design', 'design'), 'test-plan': done('test', 'design') };
const result = (part: string, extra: Partial<BuildPartResult> = {}): BuildPartResult => ({
  part, tasks: ['T04'], commit: 'abcdef1234', rounds: 0, g4: { passed: true, steps: [], hdsdMissing: [] }, mode: 'sequential', branch: null, reverted: [], assumptions: [],
  tokensIn: 5000, tokensOut: 1000, cacheReadTokens: 4000, freshSessions: 0, ...extra,
}) as BuildPartResult;
const REQS = [
  { id: 'R01', title: 'Đăng nhập', desc: 'Đăng nhập bằng email', module: 'auth', part: 'build-foundation', order: 0, tests: 3 },
  { id: 'R06', title: 'Đặt món', desc: 'Đặt món tại bàn', module: 'order', part: 'build-module:order', order: 1001, tests: 4 },
  { id: 'R08', title: 'Hủy đơn', desc: 'Hủy đơn khi bếp chưa nhận', module: 'order', part: 'build-module:order', order: 1002, tests: 2 },
  { id: 'R09', title: 'Thanh toán', desc: '', module: 'pay', part: 'build-module:pay', order: 2003, tests: 0 },
];
const view = (parts: BuildPartResult[] = []) => ({ reqs: REQS, build: { request: null, parts, workers: 1 } }) as unknown as ProjectView;
const snap = (tasks: Record<string, TaskView>, extra: Partial<TeamSnapshot> = {}): TeamSnapshot =>
  ({ ...emptySnapshot(), status: 'running', steps: { analyze: 'done', design: 'done', scaffold: 'done', build: 'running' }, tasks, ...extra }) as TeamSnapshot;

beforeEach(() => { fpUi.mod = 'all'; fpUi.q = ''; fpUi.open = new Set(); fpUi.box = true; });

describe('Tiến độ chức năng (S2-86)', () => {
  it('phân loại từng requirement theo phần build: xong, đang làm, đang sửa lỗi (test trượt có mã AT-R08-), chờ', () => {
    const s = snap({
      ...ANALYSIS,
      'build-foundation': done('build', 'build'),
      'build-module:order': t('build', 'build', 'retrying', { note: 'AT-R08-02 trượt: test đúng đặc tả, sửa lượt 2', startedAt: '2026-12-18T07:20:00.000Z' }),
      'build-module:pay': t('build', 'build', 'waiting'),
    });
    const rows = featureRows(s, view([result('_foundation')]));
    const by = Object.fromEntries(rows.map((r) => [r.id, r]));
    expect(by.R01).toMatchObject({ state: 'done', stages: ['d', 'd', 'd', 'd', 'd', 'd', 'd'], tests: { passed: 3, total: 3 }, commit: 'abcdef1234' });
    expect(by.R01!.sub).toBe('3/3 test đạt · commit abcdef1');
    expect(by.R06).toMatchObject({ state: 'live', stages: ['d', 'd', 'd', 'd', 'd', 'l', 'w'], agent: 'Build Agent' });
    expect(by.R06!.sub).toContain('Build Agent · viết code module order');
    // Ghi chú lỗi của R08 (cùng phiên build module order) không gắn sang R06.
    expect(by.R06!.sub).not.toContain('AT-R08');
    expect(by.R06!.note).toBeNull();
    expect(by.R08!.note).toContain('AT-R08-02');
    expect(by.R08).toMatchObject({ state: 'fix', stages: ['d', 'd', 'd', 'd', 'd', 'l', 'f'] });
    expect(by.R09).toMatchObject({ state: 'wait', tests: null });
    expect(by.R09!.sub).toBe('Chờ tới lượt build module pay');
    // Token phần build: token mới (bỏ phần đọc lại cache).
    expect(by.R01!.tokens).toBe(2000);
  });

  it('test nghiệm thu trượt trong kết quả G4 của phần build: requirement đó cần sửa, requirement khác trong module vẫn xong', () => {
    const acc = { ok: false, total: 6, passed: 5, failed: [{ id: 'AT-R08-02', title: 'Hủy đơn đã sang bếp', error: '409' }], ms: 1 };
    const s = snap({ ...ANALYSIS, 'build-module:order': done('build', 'build') });
    const rows = featureRows(s, view([result('order', { g4: { passed: true, steps: [], hdsdMissing: [], acceptance: acc } })]));
    const by = Object.fromEntries(rows.map((r) => [r.id, r]));
    expect(by.R06!.state).toBe('done');
    expect(by.R08).toMatchObject({ state: 'fix', failedTests: ['AT-R08-02'], tests: { passed: 1, total: 2 } });
  });

  it('chưa yêu cầu build: chức năng chờ "Build đủ chức năng"; Agent Test đang chạy thì mọi chức năng đang ở bước Test', () => {
    const before = featureRows(snap({ ...ANALYSIS }, { steps: { analyze: 'done', design: 'done', scaffold: 'done', build: 'pending' } }), view());
    expect(before.every((r) => r.state === 'wait')).toBe(true);
    expect(before[0]!.sub).toBe('Chờ bấm Build đủ chức năng');
    const testing = featureRows(snap({ ...ANALYSIS, 'test-plan': t('test', 'design', 'running') }), view());
    expect(testing.every((r) => r.state === 'live' && r.stages[4] === 'l')).toBe(true);
    expect(testing[0]!.agent).toBe('Agent Test');
    expect(testing[0]!.sub).toBe('Agent Test · sinh test nghiệm thu');
  });

  it('ba cột Chờ / Đang làm / Xong; đang sửa lỗi xếp đầu cột Đang làm; lọc module và tìm', () => {
    const s = snap({ ...ANALYSIS, 'build-foundation': done('build', 'build'), 'build-module:order': t('build', 'build', 'retrying', { note: 'AT-R08-02 trượt' }) });
    const rows = featureRows(s, view([result('_foundation')]));
    const html = renderFpBody(rows);
    const col = (k: string) => html.split(`fp-col ${k}`)[1]!.split('</section>')[0]!;
    expect(col('wait')).toContain('R09');
    expect(col('live').indexOf('R08')).toBeLessThan(col('live').indexOf('R06'));
    expect(col('live')).toContain('ĐANG SỬA LỖI');
    expect(col('done')).toContain('R01');
    fpUi.mod = 'pay';
    expect(renderFpBody(rows)).not.toContain('R01');
    fpUi.mod = 'all';
    fpUi.q = 'hủy';
    const q = renderFpBody(rows);
    expect(q).toContain('R08');
    expect(q).not.toContain('R06');
  });

  it('bấm thẻ mở chi tiết: mô tả, thông tin, 7 bước, log; không dùng style nội dòng (CSP webview)', () => {
    const s = snap({ ...ANALYSIS, 'build-module:order': t('build', 'build', 'running', { note: 'npm run typecheck … đạt' }) });
    fpUi.open.add('R06');
    const html = renderProgress(s, view(), '3:00');
    expect(html).toContain('Tiến độ chức năng');
    expect(html).toContain('Đặt món tại bàn');
    expect(html).toContain('class="fp-steps"');
    expect(html).toContain('› npm run typecheck … đạt');
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain('còn khoảng 3:00');
    expect(html).not.toMatch(/style="/);
    // Bảng việc cũ của từng Agent đã bỏ (bản duyệt 18/12).
    expect(html).not.toContain('Bảng việc của từng Agent');
  });

  it('dự án chưa có requirement (Spec chưa xong): lời nhắc, không có bảng việc cũ', () => {
    const html = renderProgress(snap({}), { reqs: [] } as unknown as ProjectView, '');
    expect(html).toContain('Danh sách chức năng hiện ở đây khi Spec Agent viết xong requirement.');
    expect(html).not.toContain('<table');
  });

  it('Chạy thử (Agent giả, không có dự án): bảng chạy với chức năng mẫu theo việc của bộ Agent giả', () => {
    const demo = snap({ ...ANALYSIS, ux: done('ux', 'design'), build: t('build', 'build', 'running', { startedAt: '2026-12-18T07:20:00.000Z' }) });
    const rows = featureRows(demo, null);
    expect(rows.map((r) => r.id)).toEqual(['R01', 'R07', 'R12', 'R15']);
    expect(rows.every((r) => r.state === 'live' && r.stages[5] === 'l')).toBe(true);
    const html = renderProgress(demo, null, '');
    expect(html).toContain('VIỆC ĐANG LÀM');
    expect(html).toContain('Đặt món');
  });

  it('thoát HTML trong tên chức năng và ghi chú', () => {
    const v = { reqs: [{ ...REQS[1]!, title: 'Đặt <món>' }], build: { request: null, parts: [], workers: 1 } } as unknown as ProjectView;
    fpUi.open.add('R06');
    const html = renderProgress(snap({ ...ANALYSIS, 'build-module:order': t('build', 'build', 'running', { note: '<script>' }) }), v, '');
    expect(html).toContain('Đặt &lt;món&gt;');
    expect(html).not.toContain('<script>');
  });

  it('quy đổi tiền lần chạy (S2-88): token × giá model của Agent; phần build xong dùng kết quả (cache đọc 1/10 giá); VNĐ theo tỉ giá', () => {
    const pricing = { vndPerUsd: 26_000, agents: { spec: { model: 'claude-sonnet-5-5', usdInPerM: 2, usdOutPerM: 10 }, build: { model: 'claude-sonnet-5-5', usdInPerM: 2, usdOutPerM: 10 } } };
    const v = { ...view([result('order')]), pricing } as unknown as ProjectView;
    const s = snap({
      spec: t('spec', 'analyze', 'done', { tokensIn: 100_000, tokensOut: 10_000 }),
      // Phần build xong: kết quả 5.000 vào (4.000 đọc cache), 1.000 ra; token thô của việc bị bỏ.
      'build-module:order': t('build', 'build', 'done', { tokensIn: 999_999, tokensOut: 999_999 }),
      // Agent không có trong bảng giá (model lạ) thì không tính.
      ux: t('ux', 'design', 'done', { tokensIn: 50_000, tokensOut: 5_000 }),
    }, { tokensIn: 1_150_000, tokensOut: 1_015_000, calls: 3, cacheHits: 0 });
    // spec: 100k×2 + 10k×10 = 0,3 USD; build: 1k×2 + 4k×0,2 + 1k×10 = 0,0128 USD.
    expect(runCostUsd(s, v)).toBeCloseTo(0.3128, 6);
    expect(vnd(0.3128, 26_000)).toBe('8.000 đ');
    expect(renderProgress(s, v, '')).toContain('≈ 8.000 đ quy đổi · 3 lời gọi');
    // Không có bảng giá (Chạy thử, Agent giả): không hiện tiền.
    expect(runCostUsd(s, null)).toBeNull();
    expect(renderProgress(s, null, '')).not.toContain('quy đổi');
  });

  it('hai chế độ (S2-89): API key chỉ quy theo giá API; gói Claude chỉ hiện tiền gói = token chưa cache × giá gói ÷ sức chứa', () => {
    const agents = { spec: { model: 'claude-sonnet-5-5', usdInPerM: 2, usdOutPerM: 10 } };
    // 6,1 triệu token chưa cache (5,5 tr vào + 0,6 tr ra).
    const s = snap({ spec: t('spec', 'analyze', 'done', { tokensIn: 5_500_000, tokensOut: 600_000 }) }, { tokensIn: 5_500_000, tokensOut: 600_000, calls: 1 });
    // Giá API: 5,5×2 + 0,6×10 = 17 USD.
    const apiKey = { ...view(), pricing: { vndPerUsd: 26_000, agents, plan: null } } as unknown as ProjectView;
    expect(runCostText(s, apiKey)).toBe('≈ 442.000 đ quy đổi');
    // Gói Pro 22 USD, sức chứa 105 triệu: 6,1/105 × 22 = 1,278 USD ≈ 33.000 đ, 5,8% gói tháng.
    const plan = { ...view(), pricing: { vndPerUsd: 26_000, agents, plan: { usdPerMonth: 22, tokensPerMonth: 105_000_000 } } } as unknown as ProjectView;
    // Dùng gói thì chỉ hiện tiền gói (không kèm giá API).
    expect(runCostText(s, plan)).toBe('≈ 33.000 đ gói (5,8% gói tháng)');
    expect(pctTxt(0.0004)).toBe('<0,1%');
    expect(pctTxt(0.25)).toBe('25%');
  });

  it('token chưa cache: phần build xong bỏ phần đọc lại cache', () => {
    const s = snap({ 'build-module:order': t('build', 'build', 'done', { tokensIn: 9_999, tokensOut: 9_999 }), spec: t('spec', 'analyze', 'done', { tokensIn: 100, tokensOut: 10 }) });
    // Kết quả phần build: 5.000 vào (4.000 đọc cache) + 1.000 ra = 2.000; spec 110.
    expect(runFreshTokens(s, view([result('order')]))).toBe(2110);
  });
});
