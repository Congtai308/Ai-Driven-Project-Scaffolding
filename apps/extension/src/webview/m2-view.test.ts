import { ARCH_LABEL, CRITIC_KIND_LABEL, G3_STEP_LABEL, QUALITY_LABEL, STRESS_LABEL, type G3StepId, type ProjectView } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import { m2Draft, m2Features, renderM2 } from './m2-view.js';
import { ARCH_NAMES, CRITERIA_NAMES, G3_STEP_NAMES, ISSUE_KIND_NAMES, STRESS_NAMES, renderResult } from './result-view.js';
import { renderTeam } from './team-view.js';
import { emptySnapshot } from '@aipco/contracts';

const H = 'a'.repeat(64);
const view = (over: Partial<ProjectView> = {}): ProjectView => ({
  dir: 'D:\\du-an\\quan-ca-phe',
  name: 'Quán <cà phê>',
  runMode: 'review',
  proposal: {
    hash: H,
    data: {
      slug: 'quan-ca-phe', systemType: 'Bán hàng', summary: 'Web đặt món', goal: 'Khách tự đặt món',
      features: [
        { id: 'F01', name: 'Đăng nhập', description: '', module: 'auth', priority: 'Must' },
        { id: 'F02', name: 'Đặt món', description: '', module: 'orders', priority: 'Must' },
      ],
      roadmap: [{ name: 'Tích điểm', description: '', dependsOn: [] }],
      questions: [{ id: 'Q1', question: 'Có thanh toán online?', why: 'Ảnh hưởng luồng đặt', options: ['Có', 'Không'], suggested: 'Không' }],
    },
  },
  confirmed: null,
  answers: null,
  review: null,
  architecture: null,
  designHash: null,
  designApproved: false,
  scaffold: null,
  ...over,
});

describe('M2 Chức năng & hỏi lại', () => {
  it('bản nháp đầu: giữ hết chức năng, đáp án đề xuất, chưa khóa stack nên chưa cho xác nhận', () => {
    const d = m2Draft(view())!;
    expect(d).toEqual({ hash: H, removed: [], added: '', answers: { Q1: 'Không' }, locked: false });
    const html = renderM2(view(), d);
    expect(html).toContain('Quán &lt;cà phê&gt;');
    expect(html).toContain('(đề xuất)');
    expect(html).toMatch(/data-action="m2.confirm" disabled/);
    expect(html).toContain('Tick khóa stack');
  });

  it('bỏ một chức năng, thêm hai dòng: mã nối tiếp, khóa stack thì cho xác nhận', () => {
    const v = view();
    const d = { ...m2Draft(v)!, removed: ['F02'], added: 'Xuất hóa đơn\n \nĐặt bàn trước', locked: true };
    expect(m2Features(v, d).map((f) => `${f.id} ${f.name}`)).toEqual(['F01 Đăng nhập', 'F03 Xuất hóa đơn', 'F04 Đặt bàn trước']);
    const html = renderM2(v, d);
    expect(html).not.toMatch(/data-action="m2.confirm" disabled/);
    expect(html).toContain('class="off"');
  });

  it('có nút chọn tất cả và bỏ chọn tất cả; đang giữ hết thì nút chọn tất cả bị khóa', () => {
    const v = view();
    const all = renderM2(v, m2Draft(v));
    expect(all).toMatch(/data-action="m2.all" disabled/);
    expect(all).toContain('data-action="m2.none"');
    const none = renderM2(v, { ...m2Draft(v)!, removed: ['F01', 'F02'] });
    expect(none).toMatch(/data-action="m2.none" disabled/);
    expect(none).not.toMatch(/data-action="m2.all" disabled/);
  });

  it('chưa có đề xuất: hướng về màn Dự án', () => {
    expect(renderM2(view({ proposal: null }), null)).toContain('chưa đề xuất');
    expect(renderM2(null, null)).toContain('Chưa chọn dự án');
  });

  it('đã xác nhận trước đó: giữ lựa chọn cũ', () => {
    const v = view({
      answers: { Q1: 'Có' },
      confirmed: { features: [{ id: 'F01', name: 'Đăng nhập', description: '', module: 'auth', priority: 'Must' }], answers: [], stackLocked: true, by: 'user' },
    });
    expect(m2Draft(v)).toMatchObject({ removed: ['F02'], answers: { Q1: 'Có' }, locked: true });
    expect(renderM2(v, m2Draft(v))).toContain('Bạn đã xác nhận');
  });
});

describe('M2: yêu cầu Agent Trích xuất đọc từ tài liệu (UC-20)', () => {
  it('tóm tắt số yêu cầu, chỗ mâu thuẫn, file không đọc được; có dẫn nguồn', () => {
    const v = view({
      extracted: {
        items: [
          { id: 'X01', role: 'Khách', action: 'Đặt món <tại bàn>', data: [], constraints: ['Tối đa 20 món'], quote: 'Khách đặt món', flags: ['conflict'], note: '', source: { file: 'SRS.docx', section: 'Đặt món', loc: 'đoạn 4' } },
          { id: 'X02', role: 'Khách', action: 'Đặt món tại bàn', data: [], constraints: ['Tối đa 10 món'], quote: 'Khách đặt món', flags: ['conflict'], note: '', source: { file: 'Bien-ban.pdf', section: '', loc: 'trang 2, dòng 3' } },
        ],
        conflicts: [{ items: ['X01', 'X02'], note: 'Ràng buộc khác: 20 món / 10 món' }],
        sources: [
          { file: 'SRS.docx', blocks: 40, parts: 2 },
          { file: 'Bien-ban.pdf', blocks: 12, parts: 1 },
          { file: 'scan.pdf', blocks: 0, parts: 0, problem: 'scan.pdf: PDF không có lớp chữ (ảnh chụp hoặc bản quét).' },
        ],
      },
    });
    const html = renderM2(v, m2Draft(v));
    expect(html).toContain('Yêu cầu trích từ tài liệu');
    expect(html).toContain('2 yêu cầu từ 2 tài liệu');
    expect(html).toContain('Đặt món &lt;tại bàn&gt;');
    expect(html).toContain('SRS.docx · đoạn 4');
    expect(html).toContain('Ràng buộc khác: 20 món / 10 món');
    expect(html).toContain('scan.pdf: PDF không có lớp chữ');
  });
});

describe('M3 điểm duyệt và M4 kết quả', () => {
  const arch: ProjectView['architecture'] = {
    pattern: 'modular-monolith',
    scores: [{ pattern: 'modular-monolith', score: 4, reasons: ['Nhiều module'] }],
    modules: [{ id: 'orders', name: 'Đặt món', requirements: ['R02'], entities: ['ENT-ORDER'], dependsOn: ['auth'] }],
    contractHash: '0123456789abcdef',
    adr: '# ADR-001',
    roadmap: [{ name: 'Tích điểm', modules: ['orders'], plan: 'Gắn vào module orders (dùng chung dữ liệu, không thêm module)' }],
  };

  it('nhãn kiến trúc và tiêu chí khớp contracts', () => {
    expect(ARCH_NAMES).toEqual(ARCH_LABEL);
    expect(CRITERIA_NAMES).toEqual(QUALITY_LABEL);
    expect(ISSUE_KIND_NAMES).toEqual(CRITIC_KIND_LABEL);
    expect(STRESS_NAMES).toEqual(STRESS_LABEL);
  });

  it('M3 chờ duyệt thiết kế: hiện kiến trúc và nút Duyệt; chờ M2 thì có nút mở M2', () => {
    const s = { ...emptySnapshot(), status: 'paused' as const, pauseReason: 'review' as const, pauseScreen: 'M3', pauseDetail: 'Thiết kế xong' };
    const html = renderTeam(s, view({ architecture: arch }));
    expect(html).toContain('data-action="design.approve"');
    expect(html).toContain('Modular monolith');
    // Lộ trình (FR-49): thấy chỗ đã chừa trước khi duyệt.
    expect(html).toContain('Tích điểm');
    expect(html).toContain('Gắn vào module orders');
    const m2 = renderTeam({ ...s, pauseScreen: 'M2' }, view());
    expect(m2).toContain('data-screen="M2"');
  });

  it('M4: số liệu khung, G3, điểm chất lượng; chưa có khung thì hướng về M3', () => {
    expect(renderResult(view())).toContain('chưa có khung');
    const html = renderResult(
      view({
        architecture: arch,
        review: { score: 92.5, byCriterion: { unambiguous: 100, singular: 90, verifiable: 85, traceable: 95, complete: 92.5 }, findings: [], issues: [], ticketsOpened: 0 },
        scaffold: { slug: 'quan-ca-phe', files: 1234, counts: { requirements: 12, entities: 6, endpoints: 30, pages: 14, modules: 4 }, validator: { errors: 0, warnings: 2, issues: [] }, outDir: 'quan-ca-phe' },
      }),
    );
    expect(html).toContain('G3 đạt');
    expect(html).toContain('1.234');
    expect(html).toContain('92,5/100');
    expect(html).toContain('data-action="result.prompt"');
    expect(html).toContain('data-action="result.report"');
    // CSP của webview chặn style trong thẻ: thanh điểm dùng <meter>, không dùng style=.
    expect(html).toContain('<meter min="0" max="100" value="85"');
    expect(html).not.toContain('style=');
    // Khung nằm trong thư mục con mang tên dự án.
    expect(html).toContain('D:\\du-an\\quan-ca-phe\\quan-ca-phe</code>');
  });

  it('M4: G3 chạy thật: 6 bước, các lần sửa kèm nguồn, chưa đạt thì nói bước lỗi; tên bước giống contracts', () => {
    expect(G3_STEP_NAMES).toEqual(G3_STEP_LABEL);
    const scaffold = { slug: 'quan-ca-phe', files: 10, counts: { requirements: 2, entities: 2, endpoints: 4, pages: 3, modules: 2 }, validator: { errors: 0, warnings: 0, issues: [] }, outDir: 'quan-ca-phe' };
    const ok = (id: G3StepId) => ({ id, ok: true, ms: 1500, tail: '' });
    const passed = renderResult(view({ scaffold, g3: {
      status: 'passed', rounds: 1, patchesApplied: [], designIssue: null,
      steps: (['install', 'lint', 'typecheck', 'build', 'test', 'health'] as const).map(ok),
      fixes: [{ round: 1, files: [{ path: 'backend/src/<main>.ts', origin: 'template' }, { path: 'frontend/src/router.tsx', origin: 'design' }], summary: 'Sửa import', reverted: null }],
    } }));
    expect(passed).toContain('Chạy thử khung (G3)');
    expect(passed).toContain('Health (backend + PostgreSQL)');
    expect(passed.match(/class="g3-step (ok|bad)"/g)).toHaveLength(6);
    expect(passed).toContain('[lỗi mẫu AIPSO]');
    expect(passed).toContain('backend/src/&lt;main&gt;.ts');
    expect(passed).toContain('đã mở phiếu cho Thiết kế module');
    expect(passed).not.toContain('style=');
    const failed = renderResult(view({ scaffold, g3: { status: 'failed', rounds: 2, patchesApplied: [], designIssue: null, fixes: [], steps: [ok('install'), { id: 'lint', ok: false, ms: 900, tail: 'src/x.ts: lỗi <a>' }] } }));
    expect(failed).toContain('G3 chạy thật chưa đạt');
    // Chip tổng không được báo "G3 đạt" khi kiểm tĩnh đạt mà chạy thật chưa đạt.
    expect(failed).toContain('G3 chưa đạt');
    expect(failed).not.toContain('G3 đạt:');
    expect(passed).toContain('G3 đạt');
    expect(failed).toContain('src/x.ts: lỗi &lt;a&gt;');
  });

  it('M4: lỗ hổng Phản biện tìm bằng AI (FR-52) và kết luận sức chịu kiến trúc (FR-55), có thoát HTML', () => {
    const html = renderResult(
      view({
        architecture: arch,
        archReview: { items: [{ name: 'Tích điểm', verdict: 'core-change', modules: ['orders'], coreChanges: [{ owner: 'domain', target: 'ENT-ORDER', change: 'Thêm trường <tổng tiền>' }], note: '' }], ticketsOpened: 1 },
        review: {
          score: 92.5,
          byCriterion: { unambiguous: 100, singular: 90, verifiable: 85, traceable: 95, complete: 92.5 },
          findings: [],
          issues: [{ target: 'R02', kind: 'contradiction', severity: 'critical', owner: 'spec', message: 'R02 <mâu thuẫn> BR-01', suggestion: '' }],
          ticketsOpened: 1,
        },
        scaffold: { slug: 'quan-ca-phe', files: 10, counts: { requirements: 2, entities: 2, endpoints: 4, pages: 3, modules: 2 }, validator: { errors: 0, warnings: 0, issues: [] }, outDir: 'quan-ca-phe' },
      }),
    );
    expect(html).toContain('1 lỗ hổng AI tìm ra, 1 phiếu đã gửi Agent sở hữu');
    expect(html).toContain('Mâu thuẫn · nghiêm trọng');
    expect(html).toContain('R02 &lt;mâu thuẫn&gt; BR-01');
    expect(html).toContain('Phải sửa phần lõi');
    expect(html).toContain('ENT-ORDER: Thêm trường &lt;tổng tiền&gt;');
  });
});
