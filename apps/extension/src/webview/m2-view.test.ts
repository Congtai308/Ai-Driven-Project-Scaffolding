import { ARCH_LABEL, ASPECTS, ASPECT_LABEL, CRITIC_KIND_LABEL, G3_STEP_LABEL, QUALITY_LABEL, STRESS_LABEL, type G3StepId, type ProjectView } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import { ASPECT_IDS, ASPECT_NAMES, m2Draft, m2Features, questionOrder, renderM2 } from './m2-view.js';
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
      assumptions: [],
      roadmap: [{ name: 'Tích điểm', description: '', dependsOn: [] }],
      questions: [{ id: 'Q1', question: 'Có thanh toán online?', why: 'Ảnh hưởng luồng đặt', kind: 'single', impact: 'high', sources: [], round: 1, options: ['Có', 'Không'], unit: '', suggested: 'Không' }],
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
    expect(d).toEqual({ hash: H, removed: [], added: '', answers: { Q1: 'Không' }, locked: false, skills: [] });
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
    expect(html).toContain('class="ftile off"');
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

  it('câu hỏi theo dạng: chọn một có Ý khác, chọn nhiều, số có đơn vị, viết ngắn; luôn có Để Agent quyết; hỏi từng câu, Cao trước Vừa trước Thấp', () => {
    const q = (id: string, over: object) => ({ id, question: `Câu ${id}`, why: '', kind: 'single' as const, impact: 'medium' as const, sources: [], round: 1, options: [], unit: '', suggested: 'A', ...over });
    const v = view();
    v.proposal!.data.questions = [
      q('Q1', { impact: 'high', options: ['A', 'B'], sources: ['X03'] }),
      q('Q3', { kind: 'number', suggested: '12', unit: 'ly', impact: 'low' }),
      q('Q2', { kind: 'multi', options: ['A', 'B', 'C'], suggested: 'A; C' }),
      q('Q4', { kind: 'text', suggested: 'Theo giờ quán' }),
    ];
    expect(questionOrder(v).map((x) => x.id)).toEqual(['Q1', 'Q2', 'Q4', 'Q3']);
    const d = { ...m2Draft(v)!, answers: { Q1: 'Thanh toán tại quầy', Q2: 'A; C', Q3: '12', Q4: 'Để Agent quyết' } };
    const at = (i: number) => renderM2(v, d, 'all', i);
    expect(at(0)).toMatch(/<input type="text" data-q="Q1" data-other value="Thanh toán tại quầy"/);
    expect(at(0)).toContain('Căn cứ: X03');
    expect(at(0)).toContain('Ảnh hưởng cao');
    expect(at(0)).not.toContain('<legend>Q2.');
    expect(at(0)).toContain('data-qnav="-1" disabled>‹ Câu trước');
    expect(at(1)).toMatch(/data-qm="Q2" value="A" checked[\s\S]*data-qm="Q2" value="B">[\s\S]*data-qm="Q2" value="C" checked/);
    expect(at(2)).toMatch(/name="q-Q4" data-q="Q4" value="Để Agent quyết" checked/);
    expect(at(3)).toMatch(/type="number" data-q="Q3" value="12"[^>]*> ly/);
    expect(at(3)).not.toContain('Câu tiếp');
    for (const i of [0, 1, 2, 3]) expect(at(i).match(/value="Để Agent quyết"/g)).toHaveLength(1);
    // Chấm tiến độ: câu đã qua có dấu tích, câu đang hỏi đánh dấu; số câu ở đầu khối.
    expect(at(2)).toMatch(/class="qdot ok" data-qnav="0"/);
    expect(at(2)).toMatch(/class="qdot on" data-qnav="2"[^>]*aria-current="step"/);
    expect(at(2)).toContain('Câu 3/4');
    // Vượt giới hạn thì giữ câu cuối.
    expect(renderM2(v, d, 'all', 99)).toContain('Câu 4/4');
  });

  it('câu hỏi vòng 2 hỏi trước kèm thông báo; bản nháp điền sẵn đáp án đề xuất của câu vòng 2', () => {
    const v = view({ followups: { questions: [{ id: 'Q101', question: 'Cổng thanh toán nào?', why: 'Bạn chọn có thanh toán', kind: 'single', impact: 'high', sources: [], round: 2, options: ['Ví', 'Thẻ'], unit: '', suggested: 'Ví' }] } });
    const d = m2Draft(v)!;
    expect(d.answers.Q101).toBe('Ví');
    const html = renderM2(v, d);
    expect(html).toContain('Spec Agent hỏi thêm 1 câu');
    expect(html).toContain('Cổng thanh toán nào?');
    expect(renderM2(v, d, 'all', 1)).toContain('Có thanh toán online?');
  });

  it('không có câu hỏi nào: báo tài liệu đã đủ rõ', () => {
    const v = view();
    v.proposal!.data.questions = [];
    expect(renderM2(v, m2Draft(v)!)).toContain('không cần hỏi thêm');
  });

  it('skill cho khung: nhóm theo ý, lượt cài, nguồn tin cậy hay không, đề xuất tick sẵn; lỗi tìm thì báo; không tìm thì không có khối', () => {
    const c = (id: string, trusted: boolean, recommended: boolean, installs: number) => ({ id, repo: id.split('@')[0]!, skill: id.split('@')[1]!, installs, url: `https://skills.sh/${id}`, wish: 'Tối ưu DB', trusted, recommended });
    const v = view({ skillCandidates: { queries: [{ wish: 'Tối ưu DB', query: 'postgres performance' }], candidates: [c('prisma/skills@prisma-postgres', true, true, 459_700), c('wshobson/agents@postgresql-table-design', false, false, 30_100)], error: null } });
    const d = m2Draft(v)!;
    expect(d.skills).toEqual(['prisma/skills@prisma-postgres']);
    const html = renderM2(v, d);
    expect(html).toContain('Skill cho khung');
    expect(html).toContain('data-skill="prisma/skills@prisma-postgres" checked');
    expect(html).toContain('data-skill="wshobson/agents@postgresql-table-design">');
    expect(html).toContain('460K lượt cài');
    expect(html).toContain('Nguồn khác, xem kỹ trước khi cài');
    // Đã chọn ở M2 trước đó thì giữ lựa chọn đó.
    expect(m2Draft(view({ ...v, skillsPicked: [] }))!.skills).toEqual([]);
    expect(renderM2(view({ skillCandidates: { queries: [], candidates: [], error: 'Không tìm được skill (mất mạng).' } }), m2Draft(view())!)).toContain('mất mạng');
    expect(renderM2(view(), m2Draft(view())!)).not.toContain('Skill cho khung');
  });

  it('mức hỏi: nhãn Từ tài liệu / Ngoài SRS, bổ trợ mức Could để trống, cảnh báo khi bỏ chức năng của tài liệu, giả định Agent tự chọn', () => {
    const v = view();
    v.proposal!.data.features = [
      { id: 'F01', name: 'Đặt món', description: '(FR-01) Khách đặt món', module: 'orders', priority: 'Must', origin: 'srs' },
      { id: 'F02', name: 'Đăng xuất', description: '(Bổ trợ) Đăng xuất', module: 'auth', priority: 'Should', origin: 'extra' },
      { id: 'F03', name: 'Tra đơn', description: '(Bổ trợ) Tra đơn bằng mã', module: 'orders', priority: 'Could', origin: 'extra' },
    ];
    v.proposal!.data.assumptions = ['Mặc định: danh sách 20 dòng mỗi trang'];
    const d = m2Draft(v)!;
    expect(d.removed).toEqual(['F03']);
    const html = renderM2(v, d);
    expect(html).toMatch(/F01 Đặt món<\/span><span class="ft-tags"><span class="chip [a-z]+">[^<]+<\/span> <span class="chip soft">Từ tài liệu<\/span>/);
    expect(html.match(/Ngoài SRS/g)).toHaveLength(2);
    expect(html).toContain('Agent đã tự chọn 1 mặc định');
    expect(html).not.toContain('Bạn đang bỏ');
    expect(renderM2(v, { ...d, removed: ['F01'] })).toContain('Bạn đang bỏ 1 chức năng có trong tài liệu yêu cầu: Đặt món');
  });

  it('mức Nâng cao: thanh bao phủ, ô khía cạnh trỏ tới nhóm câu hỏi; nhãn khía cạnh khớp contracts', () => {
    const q = (id: string, aspect: 'K1' | 'K4') => ({ id, question: `Câu ${id}`, why: '', kind: 'single' as const, impact: 'medium' as const, sources: [], round: 1, options: ['A', 'B'], unit: '', suggested: 'A', aspect });
    const v = view({ coverage: { aspects: ASPECTS.map((id) => ({ id, status: id === 'K2' || id === 'K9' ? 'decided' as const : 'open' as const, evidence: [], note: id === 'K4' ? 'Chưa nói trang 404' : '' })) } });
    v.proposal!.data.questions = [q('Q1', 'K4'), q('Q2', 'K1')];
    const html = renderM2(v, m2Draft(v)!);
    expect(html).toContain('Độ bao phủ <span class="muted">4/10');
    expect(html).toContain('class="w40"');
    expect(html).toMatch(/<li class="asp ask" title="Chưa nói trang 404"><button type="button" class="link" data-qaspect="K4">/);
    expect(html).toMatch(/<li class="asp srs"><b>K2<\/b>/);
    expect(html).toMatch(/<li class="asp agent"><b>K3<\/b>/);
    // Hỏi theo khía cạnh, đúng thứ tự K1 trước K4.
    expect(questionOrder(v).map((x) => x.id)).toEqual(['Q2', 'Q1']);
    expect(ASPECT_IDS).toEqual([...ASPECTS]);
    expect(ASPECT_NAMES).toEqual(ASPECT_LABEL);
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

  it('nêu các mục Agent bỏ qua vì không chứa yêu cầu (thuật ngữ, lịch sử phiên bản…)', () => {
    const v = view({
      extracted: {
        items: [],
        conflicts: [],
        sources: [{ file: 'SRS.docx', blocks: 40, parts: 2, skipped: ['Lịch sử phiên bản', '1. Giới thiệu > 1.2 Thuật ngữ <viết tắt>'] }, { file: 'PRD.md', blocks: 5, parts: 1 }],
      },
    });
    const html = renderM2(v, m2Draft(v));
    expect(html).toContain('Bỏ qua vì không chứa yêu cầu');
    expect(html).toContain('SRS.docx: Lịch sử phiên bản; 1. Giới thiệu &gt; 1.2 Thuật ngữ &lt;viết tắt&gt;');
    expect(html).not.toContain('PRD.md:');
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
    expect(html).toContain('1 phiếu đã gửi Agent sở hữu');
    expect(html).toContain('Còn 1 lỗi cần sửa trước khi làm web');
    expect(html).toContain('R02 &lt;mâu thuẫn&gt; BR-01');
    expect(html).toContain('Phải sửa phần lõi');
    expect(html).toContain('ENT-ORDER: Thêm trường &lt;tổng tiền&gt;');
  });
});

describe('M4: Build đủ chức năng', () => {
  const scaffold = { slug: 'quan-ca-phe', files: 10, counts: { requirements: 2, entities: 2, endpoints: 4, pages: 3, modules: 2 }, validator: { errors: 0, warnings: 0, issues: [] }, outDir: 'quan-ca-phe' };
  const g3 = { status: 'passed' as const, rounds: 0, patchesApplied: [], designIssue: null, fixes: [], steps: [] };
  const g4 = { passed: true, steps: [{ id: 'lint' as const, ok: true, ms: 1, tail: '' }], hdsdMissing: [] };
  const part = (p: string, tasks: string[], over = {}) => ({ part: p, tasks, commit: 'abcdef1234567890', rounds: 1, g4, mode: 'parallel' as const, branch: null, reverted: [], assumptions: [], tokensIn: 1200, tokensOut: 300, cacheReadTokens: 1000, freshSessions: 0, ...over });

  it('G3 chưa đạt: không có nút build', () => {
    const html = renderResult(view({ scaffold, g3: { ...g3, status: 'failed' } }));
    expect(html).not.toContain('data-action="build.start"');
  });

  it('đội Agent đang chạy: nút build tắt, ghi rõ đang chạy (không bấm build chồng lên lần chạy đang có)', () => {
    const here = renderResult(view({ scaffold, g3, build: { request: null, parts: [], workers: 3 }, busy: { here: true, name: 'Quán' } }));
    expect(here).toMatch(/data-action="build.start" disabled title="Đội Agent đang chạy[^"]*"/);
    expect(here).toContain('Đang chạy');
    const other = renderResult(view({ scaffold, g3, build: { request: null, parts: [], workers: 3 }, busy: { here: false, name: 'Tin tức' } }));
    expect(other).toMatch(/data-action="build.start" disabled title="Đội Agent đang chạy dự án Tin tức[^"]*"/);
  });

  it('đã xong 4 bước: M4 có ô yêu cầu bổ sung; đội Agent đang chạy thì ẩn ô gửi (A5)', () => {
    const base = { scaffold, g3, build: { request: null, parts: [], workers: 3 }, done4: true, changes: [] };
    expect(renderResult(view(base))).toContain('data-action="change.submit"');
    expect(renderResult(view({ ...base, busy: { here: false, name: 'Khác' } }))).not.toContain('data-action="change.submit"');
  });

  it('M4 có test nghiệm thu (S2-83): bảng phần build ghi test đạt/tổng; cổng G4 ghi kết quả cả bộ ở phần tích hợp', () => {
    const g4 = (passed: number, total: number) => ({ passed: passed === total, steps: [], hdsdMissing: [], acceptance: { ok: passed === total, total, passed, failed: [], ms: 1 } });
    const part = (p: string, a: ReturnType<typeof g4>) => ({ part: p, tasks: ['T04'], commit: 'abcdef12', rounds: 1, g4: a, mode: 'sequential' as const, branch: null, reverted: [], assumptions: [], tokensIn: 10, tokensOut: 5, cacheReadTokens: 0, freshSessions: 0 });
    const html = renderResult(view({ scaffold, g3, build: { request: null, parts: [part('menu', g4(6, 6)), part('_integration', g4(40, 40))], workers: 3 } }));
    expect(html).toContain('test 6/6');
    expect(html).toMatch(/vòng sửa · test 40\/40/);
  });

  it('G3 đạt, chưa build: nút "Build đủ chức năng", chọn Lần lượt (mặc định) hoặc Song song N worker', () => {
    const html = renderResult(view({ scaffold, g3, build: { request: null, parts: [], workers: 3 } }));
    expect(html).toContain('data-action="build.start"');
    expect(html).toContain('Build đủ chức năng');
    expect(html).toMatch(/name="buildMode" value="sequential" checked/);
    expect(html).toContain('Song song (3 worker)');
    expect(html).not.toContain('data-action="build.openWebsite"');
  });

  it('chưa chọn cách build, khung có từ 4 module: mặc định Song song (module chạy cùng lúc)', () => {
    const big = { ...scaffold, counts: { ...scaffold.counts, modules: 7 } };
    const html = renderResult(view({ scaffold: big, g3, build: { request: null, parts: [], workers: 3 } }));
    expect(html).toMatch(/name="buildMode" value="parallel" checked/);
  });

  it('đã build: bảng từng phần (G4, vòng sửa, commit, token), nút Mở website khi tích hợp xong, dựng lại khung', () => {
    const html = renderResult(view({ scaffold, g3, build: { request: { mode: 'parallel', workers: 2, requestedAt: '2026-12-06T00:00:00.000Z', rescaffoldOk: false }, parts: [part('_foundation', ['T01', 'T02', 'T03']), part('orders', ['T04'], { g4: { ...g4, passed: false }, branch: 'mod/<x>' }), part('_integration', ['T05'])], workers: 2 } }));
    expect(html).toContain('Nền tảng');
    expect(html).toContain('Tích hợp');
    expect(html).toContain('T01–T03');
    expect(html).toContain('abcdef1');
    expect(html).toContain('G4 trượt');
    expect(html).toContain('mod/&lt;x&gt;');
    // Tích hợp đạt G4: build xong, không còn nút Build tiếp.
    // S2-148: build xong thì bỏ hẳn ô Build đủ chức năng.
    expect(html).not.toContain('Build đủ chức năng');
    expect(html).not.toContain('data-action="build.start"');
    expect(html).toContain('data-action="build.openWebsite"');
    // S2-137: build xong thì xuất được SRS nộp kèm ảnh web thật.
    expect(html).toContain('data-action="build.exportSrs"');
    expect(html).toContain('data-action="build.rescaffold"');
    expect(html).not.toContain('style=');
    // Token mới = 1.200 vào − 1.000 đọc từ cache + 300 ra; tổng kèm cache ở chú thích.
    expect(html).toContain('Token mới');
    expect(html).toMatch(/title="Tổng 1\.500 token, trong đó 1\.000 đọc lại từ cache">500</);
    const fresh = renderResult(view({ scaffold, g3, build: { request: { mode: 'sequential', workers: 1, requestedAt: '2026-12-06T00:00:00.000Z', rescaffoldOk: false }, parts: [part('orders', ['T04'], { freshSessions: 1 })], workers: 1 } }));
    expect(fresh).toContain('1 phiên mới');
    // Build dở (chưa có Tích hợp): vẫn chọn cách build và bấm Build tiếp.
    expect(fresh).toContain('Build tiếp');
    expect(fresh).toMatch(/name="buildMode" value="sequential" checked/);
  });
});

describe('M4: tab dự án (Tổng quan, File, Cấu hình)', () => {
  const scaffold = { slug: 'quan-ca-phe', files: 10, counts: { requirements: 2, entities: 2, endpoints: 4, pages: 3, modules: 2 }, validator: { errors: 0, warnings: 0, issues: [] }, outDir: 'quan-ca-phe' };
  it('Kiểm thử tách khỏi thanh tab thành nút riêng, kèm kết quả', () => {
    const html = renderResult(view({ scaffold }), 'overview');
    const nav = /<nav class="ptabs"[^]*?<\/nav>/.exec(html)![0];
    expect(nav).not.toContain('data-ptab="test"');
    expect(html).toMatch(/<button type="button" class="ptest[^"]*" data-ptab="test"[^>]*>[^]*?Kiểm thử · Chưa đủ/);
  });
  it('thanh tab có đủ 5 tab, tab đang mở đánh dấu', () => {
    const html = renderResult(view({ scaffold }), 'overview');
    for (const t of ['overview', 'story', 'github', 'files', 'config']) expect(html).toContain(`data-ptab="${t}"`);
    expect(html).toMatch(/data-ptab="overview" class="on"/);
  });
  it('màn Kiểm thử: câu hỏi dạng bấm mở, không dùng thuật ngữ ở ngoài, có nút chạy và xuất báo cáo', () => {
    const html = renderResult(view({ scaffold }), 'test');
    expect(html).toContain('Web đạt 0/');
    expect(html).toContain('<details class="tq">');
    expect(html).toContain('Yêu cầu có rõ ràng không?');
    expect(html).toContain('data-action="handover.test"');
    expect(html).toContain('data-kind="report"');
  });
  it('tab File: mỗi tài liệu một nút mở (thoát HTML)', () => {
    const html = renderResult(view({ scaffold, files: ['PROMPT.md', 'docs/TASKS.md', 'docs/<x>.md'] }), 'files');
    expect(html).toContain('data-file="PROMPT.md"');
    expect(html).toContain('data-file="docs/TASKS.md"');
    expect(html).toContain('docs/&lt;x&gt;.md');
    expect(html).toMatch(/data-ptab="files" class="on"/);
  });
  it('tab Cấu hình: cách chạy, số worker, tự build sau khung; nút lưu', () => {
    const html = renderResult(view({ scaffold, options: { runMode: 'review', workers: 4, buildAfterScaffold: true } }), 'config');
    expect(html).toMatch(/name="runMode" value="review" checked/);
    expect(html).toMatch(/name="workers"[^>]*value="4"/);
    expect(html).toMatch(/name="buildAfterScaffold" checked/);
    // Không có trường (dự án cũ): so web với mockup bật; tắt thì ô không tick.
    expect(html).toMatch(/name="compareUi" checked/);
    // S2-136: dự án cũ không có trường acceptance thì công tắc đang bật.
    expect(html).toMatch(/name="acceptance" checked/);
    expect(renderResult(view({ scaffold, options: { runMode: 'auto', workers: 3, buildAfterScaffold: false, acceptance: false } }), 'config')).not.toMatch(/name="acceptance" checked/);
    expect(renderResult(view({ scaffold, options: { runMode: 'auto', workers: 3, buildAfterScaffold: false, compareUi: false } }), 'config')).not.toMatch(/name="compareUi" checked/);
    expect(html).toContain('data-action="options.save"');
  });
});

describe('M2 giao diện R3: Spec hỏi bạn, chức năng theo module, cột Sau khi chốt', () => {
  it('nút lọc theo module có số đếm; lọc thì ẩn khối module khác; câu hỏi ở cột chính, nút xác nhận ở cột phải', () => {
    const d = m2Draft(view())!;
    const all = renderM2(view(), d);
    expect(all).toMatch(/data-mfilter="all" aria-pressed="true">Tất cả <b>2<\/b>/);
    expect(all).toMatch(/data-mfilter="orders" aria-pressed="false">orders <b>1<\/b>/);
    expect(all).toMatch(/<h2>Spec hỏi bạn<\/h2>[\s\S]*?Có thanh toán online\?[\s\S]*?<aside class="m2-right stackv">[\s\S]*?data-action="m2.confirm"/);
    expect(all).toMatch(/<b class="big">2<\/b><span class="small muted">chức năng · 2 module/);
    const only = renderM2(view(), d, 'orders');
    expect(only).toMatch(/<div class="fmod" data-module="auth" hidden>/);
    expect(only).not.toMatch(/<div class="fmod" data-module="orders" hidden>/);
    expect(all).not.toContain('style=');
  });
});

describe('M4 giao diện R3: quản lý dự án và thông số', () => {
  const scaffold = { slug: 'quan-ca-phe', files: 10, counts: { requirements: 2, entities: 2, endpoints: 4, pages: 3, modules: 2 }, validator: { errors: 0, warnings: 0, issues: [] }, outDir: 'quan-ca-phe' };
  const g3 = { status: 'passed' as const, rounds: 0, patchesApplied: [], designIssue: null, fixes: [], steps: [{ id: 'lint' as const, ok: true, ms: 1, tail: '' }] };
  const g4 = { passed: true, steps: [{ id: 'lint' as const, ok: true, ms: 1, tail: '' }], hdsdMissing: [] };
  const part = (p: string, tasks: string[]) => ({ part: p, tasks, commit: 'abcdef1234567890', rounds: 1, g4, mode: 'sequential' as const, branch: null, reverted: [], assumptions: [], tokensIn: 1200, tokensOut: 300, cacheReadTokens: 1000, freshSessions: 0 });
  const built = view({ scaffold, g3, build: { request: null, parts: [part('_foundation', ['T01', 'T02']), part('_integration', ['T03'])], workers: 3 } });
  const other = { id: '7f1c0c0e-3f5b-4f0a-9a43-1d2f3c4b5a61', name: 'Thư viện <sách>', dir: 'D:/khac', status: 'paused' as const, steps: null, lastRun: null, next: null, updatedAt: '2026-12-04T01:00:00.000Z', hasBackup: false };

  it('12 ô thông số có icon, 4 cổng có đường tới mục chi tiết, chi tiết gập mở', () => {
    const h = renderResult(built);
    expect(h.match(/<div class="metrics">[\s\S]*?<\/div><\/div><\/div>/)).not.toBeNull();
    expect(h).toContain('<div class="v num">1.000</div><div class="k">Token mới (build)</div>');
    expect(h).toContain('<div class="v num">2/2</div><div class="k">Đạt G4</div>');
    expect(h.match(/<div class="gtile">/g)).toHaveLength(4);
    // S2-158: chi tiết từng cổng ẩn, bấm Xem mới hiện.
    expect(h).toContain('<button type="button" class="go small" data-gate="g3" aria-expanded="false" aria-controls="gate-g3">');
    expect(h).toContain('<section class="gpanel" id="gate-g3" hidden>');
    expect(h).toContain('<section class="gpanel" id="gate-g4" hidden>');
    expect(h).not.toContain('<h3>Chi tiết</h3>');
    const open = renderResult(built, 'overview', [], 'g4');
    expect(open).toContain('<section class="gpanel" id="gate-g4">');
    expect(open).toContain('data-gate="g4" aria-expanded="true"');
    expect(open).toContain('<details class="parts-all" open>');
    // Khung chạy thử chưa đạt thì mở sẵn G3; người dùng đóng rồi (null) thì giữ đóng.
    const bad = view({ scaffold, g3: { ...g3, status: 'failed' as const } });
    expect(renderResult(bad)).toContain('<section class="gpanel" id="gate-g3">');
    expect(renderResult(bad, 'overview', [], null)).toContain('<section class="gpanel" id="gate-g3" hidden>');
    expect(h).not.toContain('style=');
  });

  it('dải chuyển dự án bấm được (thoát HTML), không lặp thêm thẻ Dự án khác và Tài liệu khung (đã có tab File)', () => {
    const h = renderResult(built, 'overview', [other]);
    expect(h).toContain('data-pswitch="7f1c0c0e-3f5b-4f0a-9a43-1d2f3c4b5a61"');
    expect(h).toContain('Thư viện &lt;sách&gt;');
    for (const t of ['Dự án khác', 'Tài liệu khung']) expect(h).not.toContain(t);
    expect(renderResult(built)).not.toContain('data-pswitch');
  });

  it('đã build: thanh thao tác không in cứng cổng (web có thể ở 3001), có Mở website, Đẩy GitHub; chưa build: Build đủ chức năng ở cột chính', () => {
    const h = renderResult(built);
    expect(h).toContain('data-action="build.openWebsite"');
    expect(h).not.toContain('localhost:3000');
    expect(h).toContain('data-screen="M5"');
    const fresh = renderResult(view({ scaffold, g3 }));
    expect(fresh).toContain('data-action="build.start"');
    expect(fresh).not.toContain('build.openWebsite');
  });

  it('đã build: hai khối tách riêng; chưa deploy thì không có link, có nút Deploy lên VPS (S2-151)', () => {
    const h = renderResult(built);
    expect(h).toContain('Bản đang làm');
    expect(h).toContain('Chạy thử');
    expect(h).toContain('Đưa cho người khác dùng');
    for (const a of ['build.deploy', 'build.deployPublic']) expect(h).toContain(`data-action="${a}"`);
    expect(h).not.toContain('build.deployStop');
    expect(h).toContain('Link web sẽ hiện ở đây');
    expect(h).toMatch(/<button type="button" class="dp-vps" data-action="build\.deployVps"[^>]*>[^]*?Deploy lên VPS/);
    expect(h).not.toContain('Coming soon');
    expect(renderResult(view({ scaffold, g3 }))).not.toContain('build.deploy');
  });

  it('đang chạy thì có ba link kèm Sao chép, Mở; đang đóng gói thì có Hủy và khóa nút', () => {
    const on = renderResult({ ...built, deploy: { state: 'on', url: 'http://localhost:8080', lan: 'http://192.168.0.5:8080', public: 'https://a-b.trycloudflare.com' } });
    for (const u of ['http://localhost:8080', 'http://192.168.0.5:8080', 'https://a-b.trycloudflare.com']) expect(on).toContain(`>${u}</span>`);
    expect(on.match(/data-action="build\.deployCopy"/g)).toHaveLength(3);
    expect(on.match(/data-action="build\.deployOpen"/g)).toHaveLength(3);
    expect(on).toContain('data-action="build.deployStop"');
    expect(on).toContain('Redeploy');
    // Dừng deploy đẩy ra ngoài cùng bên phải.
    expect(on.indexOf('build.deployStop')).toBeGreaterThan(on.indexOf('build.deployVps'));
    expect(on).toMatch(/<span class="spacer"><\/span><button type="button" class="dp-stop"/);
    expect(renderResult({ ...built, deploy: { state: 'off', canStop: true } })).toContain('data-action="build.deployStop"');
    const busy = renderResult({ ...built, deploy: { state: 'busy', step: 'đóng gói <web>' } });
    expect(busy).toContain('data-action="build.deployCancel"');
    expect(busy).toContain('đóng gói &lt;web&gt;');
    expect(busy).toMatch(/data-action="build\.deploy"[^>]*disabled/);
  });

  it('khối đưa lên máy chủ: 3 bước bấm mới đọc, thư mục và hai file, không có file .bat', () => {
    const h = renderResult({ ...built, dir: 'D:\\<NhaKhoa>' });
    const box = /<details class="vps-how"[^]*?<!--\/vps-->/.exec(h)![0];
    expect(box).not.toContain('<details class="vps-how" open');
    for (const t of ['Thuê VPS', 'Mua tên miền', 'Bấm nút Deploy', 'cau-hinh.env', 'cai-dat.sh', 'Không vào được web?', 'đổi mật khẩu']) expect(box).toContain(t);
    expect(box.match(/<details class="vps-step" name="vps">/g)).toHaveLength(3);
    expect(box).toContain('D:\\&lt;NhaKhoa&gt;\\dua-len-mang');
    for (const t of ['folder', 'env', 'script']) expect(box).toContain(`data-action="vps.open" data-target="${t}"`);
    expect(box).toContain('data-action="build.deployVps"');
    expect(box).not.toContain('.bat');
  });
});

describe('M4 một cột: ảnh giao diện lớn, gợi ý rồi tới yêu cầu (S2-148)', () => {
  const scaffold = { slug: 's', files: 10, counts: { requirements: 2, entities: 2, endpoints: 4, pages: 3, modules: 2 }, validator: { errors: 0, warnings: 0, issues: [] }, outDir: 's' };
  const g3 = { status: 'passed' as const, rounds: 0, patchesApplied: [], designIssue: null, fixes: [], steps: [] };
  const part = (p: string, passed = true) => ({ part: p, tasks: ['T01'], commit: 'abcdef1234567890', rounds: 1, g4: { passed, steps: [], hdsdMissing: [] }, mode: 'sequential' as const, branch: null, reverted: [], assumptions: [], tokensIn: 1, tokensOut: 1 });
  const page = (id: string) => ({ id, direction: 'd1', rounds: 0, notes: [], check: { fails: [], shots: [{ w: 1440, path: `${id}.png` }] } });
  const ui = { chosen: 'd1', directions: [{ id: 'd1', name: 'Hai nửa' }], pages: ['bo-nhan-dien', 'trang-chu', 'login', 'lich'].map(page) };
  const advice = { upgrades: [{ title: 'Hủy lịch', detail: 'Giải phóng giờ', request: 'Thêm hủy lịch' }], watch: [{ title: 'Chống dò mật khẩu', detail: 'Giới hạn đăng nhập' }], tokens: 10 };
  const full = { scaffold, g3, done4: true, ui, uiApproved: true, uiShots: { 'trang-chu.png': 'data:a', 'login.png': 'data:b' }, advice, build: { request: null, parts: [part('_foundation'), part('_integration')], workers: 3 } };

  it('thứ tự: deploy, giao diện, gợi ý, yêu cầu bổ sung, thông số; không còn cột hẹp', () => {
    const h = renderResult(view(full as never));
    const at = ['Đưa cho người khác dùng', 'class="pv-main"', 'Gợi ý nâng cấp', 'data-change="text"', 'Thông số dự án'].map((t) => h.indexOf(t));
    expect(at.every((i) => i > 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(h).not.toContain('grid-side');
  });

  it('ảnh lớn là trang đầu; ảnh thu nhỏ đủ mọi trang, trang chưa có ảnh thì xin thêm', () => {
    const h = renderResult(view(full as never));
    expect(h).toMatch(/<div class="pv-main"><img src="data:a"/);
    expect(h.match(/class="pv-thumb[ "]/g)).toHaveLength(3);
    expect(h).toContain('data-need-shot="lich.png"');
    expect(h).not.toContain('data-need-shot="login.png"');
  });

  it('gợi ý hiện sẵn giải thích, hai cột tách nhau, đưa vào yêu cầu được', () => {
    const h = renderResult(view(full as never));
    expect(h).toContain('<p>Giải phóng giờ</p>');
    expect(h).not.toContain('<details class="adv">');
    expect(h).toContain('class="adv-col up"');
    expect(h).toContain('class="adv-col watch"');
    expect(h).toContain('data-advice="Thêm hủy lịch" data-title="Hủy lịch"');
  });

  it('build xong thì bỏ ô Build đủ chức năng; chưa xong thì còn nút; câu dựng lại khung gọn', () => {
    const done = renderResult(view(full as never));
    expect(done).not.toContain('Build đủ chức năng');
    expect(done).toContain('Đổi đề hoặc thiết kế: dựng lại khung, rồi build lại.');
    const half = renderResult(view({ ...full, build: { request: null, parts: [part('_foundation'), part('_integration', false)], workers: 3 } } as never));
    expect(half).toContain('Build đủ chức năng');
    expect(renderResult(view({ scaffold, g3 }))).toContain('data-action="build.start"');
  });
});
