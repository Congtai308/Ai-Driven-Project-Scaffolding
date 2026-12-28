import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ARTIFACT_PATHS, STORE_PATHS, buildPartPath, type BuildPartResult, type Extracted, type G3Report, type QualityReview, type ScaffoldReport } from '@aipco/contracts';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { crFixture } from '../change/cr-fixture';
import { AIPSO_TEMPLATE_TAG } from './build';
import { PROJECT_REPORT_PATH, TEMPLATE_TAG, loadReportData, renderProjectReport, writeProjectReport } from './project-report';

let root = '';
afterEach(() => (root ? rmSync(root, { recursive: true, force: true }) : undefined));
let f: Awaited<ReturnType<typeof crFixture>>;
beforeAll(async () => {
  f = await crFixture();
}, 60_000);

const meta = { kind: 'x', owner: 'x', schemaVersion: 1, inputs: {}, hash: 'a'.repeat(64), runId: 'run-12345678', producedAt: '2026-12-20T00:00:00.000Z' };
const review = { score: 92, byCriterion: {}, findings: [], issues: [], ticketsOpened: 0 } as unknown as QualityReview;
const g3: G3Report = { status: 'passed', rounds: 0, steps: [{ id: 'install', ok: true, ms: 1200, tail: '' }, { id: 'lint', ok: true, ms: 800, tail: '' }], fixes: [], patchesApplied: [], designIssue: null };

/** Dự án ShopVN đã dựng khung từ tài liệu SRS.md (FR-01 = chức năng đầu tiên). */
function project(o: { build?: boolean } = {}) {
  root = mkdtempSync(join(tmpdir(), 'NGUYỄN CÔNG TÀI report '));
  const aipso = join(root, '.aipso');
  const khung = join(root, 'khung');
  const put = (rel: string, data: unknown, wrap = true) => {
    mkdirSync(join(aipso, rel, '..'), { recursive: true });
    writeFileSync(join(aipso, rel), JSON.stringify(wrap ? { meta, data } : data));
  };
  const features = f.inputs.confirmed.features.map((x, i) => (i === 0 ? { ...x, description: `(FR-01) ${x.description}` } : x));
  put(STORE_PATHS.project, { name: 'ShopVN', description: 'Web bán hàng', steps: { analyze: 'done', design: 'done', scaffold: 'done', build: o.build ? 'done' : 'pending' } }, false);
  put(STORE_PATHS.topic, { name: 'ShopVN', description: 'Web bán hàng thời trang cho shop nhỏ', source: { kind: 'docs', files: ['SRS bản 2.md'] }, uiStyle: 'ban-hang', autoUi: true }, false);
  mkdirSync(join(aipso, STORE_PATHS.docs), { recursive: true });
  writeFileSync(join(aipso, STORE_PATHS.docs, 'SRS bản 2.md'), '# SRS\nFR-01 Khách đăng ký tài khoản.');
  mkdirSync(join(aipso, 'input', 'sources'), { recursive: true });
  writeFileSync(join(aipso, 'input', 'sources', 'SRS bản 2.md.md'), '⟦dòng 1⟧ # SRS\n⟦dòng 2⟧ FR-01 Khách đăng ký tài khoản.');
  const extracted: Extracted = {
    items: [{ id: 'X01', role: 'Khách', action: 'đăng ký tài khoản', data: [], constraints: [], quote: 'FR-01 Khách đăng ký tài khoản.', flags: ['ambiguous'], note: '', source: { file: 'SRS bản 2.md', section: '3.1 Tài khoản', loc: 'dòng 2' } }],
    conflicts: [{ items: ['X01'], note: 'Mâu thuẫn mẫu | có ký tự đặc biệt' }],
    sources: [{ file: 'SRS bản 2.md', blocks: 2, parts: 1 }],
  };
  put(ARTIFACT_PATHS.extracted, extracted);
  put(ARTIFACT_PATHS.proposal, f.inputs.proposal);
  put(ARTIFACT_PATHS.confirmed, { ...f.inputs.confirmed, features, answers: [{ id: 'Q1', question: 'Có thanh toán online?', options: ['Có', 'Không'], suggested: 'Không', answer: 'Có', decidedBy: 'user' }] });
  put(ARTIFACT_PATHS.spec, f.inputs.spec);
  put(ARTIFACT_PATHS.domain, f.inputs.domain);
  put(ARTIFACT_PATHS.acceptance, f.inputs.acceptance);
  put(ARTIFACT_PATHS.review, review);
  put(ARTIFACT_PATHS.architecture, f.inputs.architecture);
  const scaffold: ScaffoldReport = { slug: 'shopvn', files: 120, counts: { requirements: 41, entities: 23, endpoints: 87, pages: 36, modules: 9 }, validator: { errors: 0, warnings: 0, issues: [] }, outDir: 'khung', contentHash: 'b'.repeat(64), skills: [] } as unknown as ScaffoldReport;
  put(ARTIFACT_PATHS.scaffold, scaffold);
  put(ARTIFACT_PATHS.g3, g3);
  mkdirSync(khung, { recursive: true });
  writeFileSync(join(khung, 'blueprint.json'), JSON.stringify(f.prevBp));
  const r1 = f.inputs.spec.requirements[0]!.id;
  put(ARTIFACT_PATHS.tests, { tests: [{ id: `AT-${r1}-01`, scope: r1 }, { id: `AT-${r1}-02`, scope: r1 }], dropped: [], uncovered: [] });
  if (o.build) {
    const part = (p: string, commit: string, extra: Partial<BuildPartResult> = {}): BuildPartResult => ({ part: p, tasks: ['T01'], commit, rounds: 1, g4: { passed: true, steps: [], hdsdMissing: [] }, mode: 'sequential', branch: null, reverted: [], assumptions: [], tokensIn: 50_000, tokensOut: 10_000, cacheReadTokens: 40_000, freshSessions: 0, ...extra }) as BuildPartResult;
    put(buildPartPath('_foundation'), part('_foundation', '1a2b3c4d5e', { g4: { passed: true, steps: [], hdsdMissing: [], acceptance: { ok: false, total: 2, passed: 1, failed: [{ id: `AT-${r1}-02`, title: 'x', error: '409' }], ms: 1, flaky: [`AT-${r1}-01`] } } }));
    put(buildPartPath('_integration'), part('_integration', '9f8e7d6c5b'));
    writeFileSync(join(khung, 'DECISIONS.md'), '| D001 | Giả định |\n| D002 | Giả định |\n');
    mkdirSync(join(khung, 'docs'), { recursive: true });
    writeFileSync(join(khung, 'docs', 'HDSD.md'), '# HDSD');
  }
  mkdirSync(join(aipso, 'runs', 'r1'), { recursive: true });
  writeFileSync(join(aipso, STORE_PATHS.calls('r1')), [
    JSON.stringify({ at: '2026-12-20T00:00:00.000Z', taskId: 'spec', agent: 'spec', provider: 'claude-code', model: 'claude-sonnet-5-5', promptVersion: 'v', tokensIn: 5_500_000, tokensOut: 600_000, cacheHit: false, durationMs: 1 }),
    'dòng hỏng',
  ].join('\n'));
  return { aipso, khung, r1 };
}

describe('Báo cáo dự án docs/BAO-CAO-DU-AN.md (S2-91)', () => {
  it('sau dựng khung: đủ 9 mục + 2 phụ lục; đầu vào chép vào docs/input/ (file gốc, bản văn bản, danh sách nguồn); mục Build ghi chưa tới', () => {
    const { aipso, khung } = project();
    const changed = writeProjectReport(aipso, khung, { copyInputs: true });
    expect(changed.sort()).toEqual(['docs/BAO-CAO-DU-AN.md', 'docs/input/README.md', 'docs/input/SRS bản 2.md', 'docs/input/SRS bản 2.md.md']);
    expect(readFileSync(join(khung, 'docs', 'input', 'SRS bản 2.md'), 'utf8')).toContain('FR-01 Khách đăng ký');
    const md = readFileSync(join(khung, PROJECT_REPORT_PATH), 'utf8');
    for (const h of ['## 1. Tóm tắt', '## 2. Đầu vào', '## 3. Làm rõ yêu cầu', '## 4. Phân tích', '## 5. Thiết kế và khung', '## 6. Build', '## 7. Nghiệm thu và tồn đọng', '## 8. Chi phí', '## 9. Yêu cầu bổ sung', '## Phụ lục A. Ma trận truy vết', '## Phụ lục B. Tài liệu trong khung']) expect(md).toContain(h);
    // Đầu vào: link tới bản trong khung (đường dẫn mã hóa khoảng trắng), mâu thuẫn trong tài liệu (ký tự | được thoát).
    expect(md).toContain('[input/SRS bản 2.md](input/SRS%20b%E1%BA%A3n%202.md)');
    expect(md).toContain('Mâu thuẫn mẫu \\| có ký tự đặc biệt');
    // Làm rõ: ai quyết.
    expect(md).toContain('| Có thanh toán online? | Có | Không | Người dùng |');
    // Báo cáo khung cũ nhúng vào mục 5, đánh số 5.x.
    expect(md).toContain('### 5.1. Số liệu chính');
    expect(md).toContain('### 5.3. Mẫu kiến trúc và lý do');
    expect(md).not.toContain('## 7. Bước tiếp theo');
    expect(md).toContain('**Chạy thử khung (G3): Đạt**');
    expect(md).toContain('_Chưa tới bước Build._');
    // Tất định: không có mã lần chạy, không thời điểm.
    expect(md).not.toContain('run-12345678');
    expect(md).not.toMatch(/2026-12-20T/);
  });

  it('truy vết SRS → chức năng → requirement → module → API/trang → test → commit; chức năng có mã FR dẫn đúng file, mục, dòng', () => {
    const { aipso, khung, r1 } = project({ build: true });
    writeProjectReport(aipso, khung, { copyInputs: true });
    const md = readFileSync(join(khung, PROJECT_REPORT_PATH), 'utf8');
    expect(md).toContain('FR-01: SRS bản 2.md · 3.1 Tài khoản · dòng 2');
    const row = md.split('\n').find((l) => l.startsWith(`| ${r1} `))!;
    expect(row).toContain('FR-01: SRS bản 2.md');
    // Module đăng nhập do phần nền tảng build: commit của nền tảng; test của requirement có trượt.
    expect(row).toContain('`1a2b3c4`');
    expect(row).toContain('2 (có trượt)');
  });

  it('sau build: bảng từng phần (commit, G4, test nghiệm thu, token mới), tồn đọng (test trượt, giả định), HDSD', () => {
    const { aipso, khung, r1 } = project({ build: true });
    writeProjectReport(aipso, khung, { copyInputs: true });
    const md = readFileSync(join(khung, PROJECT_REPORT_PATH), 'utf8');
    expect(md).toContain(`| Nền tảng | T01 | \`1a2b3c4\` | Đạt | 1/2 (trượt AT-${r1}-02) | 1 | 20.000 |`);
    expect(md).toContain(`| Test nghiệm thu còn trượt | AT-${r1}-02 |`);
    expect(md).toContain(`| Test chập chờn (trượt lần đầu, đạt khi chạy lại) | AT-${r1}-01 |`);
    expect(md).toContain('2 giả định, xem [DECISIONS.md](../DECISIONS.md)');
    expect(md).toContain('Hướng dẫn sử dụng: [HDSD.md](HDSD.md).');
  });

  it('S2-93: test Agent Test đã sửa hiện căn cứ trích nguyên văn, kỳ vọng trước và sau; phán quyết cũ không có căn cứ vẫn đọc được', () => {
    const { aipso, khung, r1 } = project({ build: true });
    const step = (count: number) => ({ id: `AT-${r1}-02`, scope: r1, level: 'e2e', polarity: 'happy', title: 't', when: 'w', then: 't', steps: [{ do: 'goto', path: '/' }, { do: 'expectCount', testid: 'card', count }] });
    writeFileSync(join(aipso, STORE_PATHS.testDisputes), JSON.stringify({
      disputes: [
        { id: `AT-${r1}-01`, part: '_foundation', verdict: 'code-wrong', reason: 'API chưa đúng', at: '2026-12-20T00:00:00.000Z' },
        { id: `AT-${r1}-02`, part: '_foundation', verdict: 'test-wrong', reason: 'seed có 4', at: '2026-12-20T00:00:00.000Z', basis: { source: 'requirement', ref: r1, quote: 'hiển thị 4 sản phẩm' }, before: step(3), after: step(4) },
      ],
      fixed: [step(4)],
    }));
    writeProjectReport(aipso, khung, { copyInputs: true });
    const md = readFileSync(join(khung, PROJECT_REPORT_PATH), 'utf8');
    expect(md).toContain('**Test đã sửa và căn cứ**');
    expect(md).toContain(`| AT-${r1}-02 | Requirement ${r1} | hiển thị 4 sản phẩm | expectCount 3 | expectCount 4 |`);
    expect(md).toContain(`| AT-${r1}-01 | Nền tảng | Test đúng, Build sửa code | API chưa đúng |`);
  });

  it('test nghiệm thu chạy tay (AIPSO chưa chạy) thì báo cáo ghi kết quả đó, không ghi "chưa chạy"', () => {
    const { aipso, khung, r1 } = project();
    mkdirSync(join(khung, 'acceptance-report'), { recursive: true });
    const spec = (n: number, ok: boolean) => ({ title: `AT-${r1}-0${n} t`, ok, tests: [{ results: [{ status: ok ? 'passed' : 'failed' }] }] });
    writeFileSync(join(khung, 'acceptance-report', 'results.json'), JSON.stringify({ suites: [{ specs: [spec(1, true), spec(2, false)] }] }));
    writeProjectReport(aipso, khung, { copyInputs: true });
    const md = readFileSync(join(khung, PROJECT_REPORT_PATH), 'utf8');
    expect(md).toContain('1/2 đạt (chạy tay)');
    expect(md).toContain(`| Test nghiệm thu còn trượt | AT-${r1}-02 |`);
  });

  it('chi phí theo chế độ AI: gói Claude theo token chưa cache ÷ sức chứa; API key theo giá model; dòng calls hỏng bị bỏ qua', () => {
    const { aipso, khung } = project();
    const d = loadReportData(aipso, khung);
    expect(d.calls).toHaveLength(1);
    // 6,1 triệu token chưa cache, gói 22 USD / 105 triệu, tỉ giá 26.000 → 33.000 đ.
    const plan = renderProjectReport(d, { vndPerUsd: 26_000, plan: { usdPerMonth: 22, tokensPerMonth: 105_000_000 }, buildModel: 'claude-sonnet-5-5' });
    expect(plan).toContain('| Spec | 1 | 6,1 triệu | 33.000 đ |');
    expect(plan).toContain('theo gói Claude 22 USD/tháng');
    // Bản ghi cũ qua Claude Code không có chi phí: token vào tính gấp đôi vì ghi cache. 5,5×4 + 0,6×10 = 28 USD = 728.000 đ.
    const api = renderProjectReport(d, { vndPerUsd: 26_000, plan: null, buildModel: 'claude-sonnet-5-5' });
    expect(api).toContain('| Spec | 1 | 6,1 triệu | 728.000 đ |');
  });

  it('ghi lại không đổi gì thì không có file đổi (khỏi commit trùng); tắt chép đầu vào thì chỉ có danh sách nguồn', () => {
    const { aipso, khung } = project();
    writeProjectReport(aipso, khung, { copyInputs: true });
    expect(writeProjectReport(aipso, khung, { copyInputs: true })).toEqual([]);
    rmSync(join(khung, 'docs'), { recursive: true, force: true });
    const changed = writeProjectReport(aipso, khung, { copyInputs: false });
    expect(changed.sort()).toEqual(['docs/BAO-CAO-DU-AN.md', 'docs/input/README.md']);
    expect(existsSync(join(khung, 'docs', 'input', 'SRS bản 2.md'))).toBe(false);
    expect(readFileSync(join(khung, 'docs', 'input', 'README.md'), 'utf8')).toContain('aipso.report.copyInputs');
  });

  it('G3 vừa trượt (chưa vào .aipso): báo cáo ghi kết quả được truyền vào; chưa có khung thì không ghi gì', () => {
    const { aipso, khung } = project();
    const failed: G3Report = { ...g3, status: 'failed', rounds: 2, steps: [{ id: 'lint', ok: false, ms: 500, tail: '' }] };
    writeProjectReport(aipso, khung, { copyInputs: true, g3: failed });
    expect(readFileSync(join(khung, PROJECT_REPORT_PATH), 'utf8')).toContain('**Chạy thử khung (G3): Chưa đạt** · 2 vòng sửa');
    expect(writeProjectReport(aipso, join(root, 'khong-co'), { copyInputs: true })).toEqual([]);
  });

  it('đề từ bộ tri thức (không có SRS): đầu vào ghi bộ tri thức, chức năng ghi nguồn bộ tri thức', () => {
    const { aipso, khung } = project();
    writeFileSync(join(aipso, STORE_PATHS.topic), JSON.stringify({ name: 'ShopVN', description: 'Web bán hàng thời trang cho shop nhỏ', source: { kind: 'knowledge', system: 'Bán hàng' }, uiStyle: 'ban-hang', autoUi: true }));
    rmSync(join(aipso, ARTIFACT_PATHS.extracted));
    writeProjectReport(aipso, khung, { copyInputs: true });
    const md = readFileSync(join(khung, PROJECT_REPORT_PATH), 'utf8');
    expect(md).toContain('Đề tạo từ bộ tri thức **Bán hàng**');
    expect(md).toContain('Bộ tri thức');
    expect(readFileSync(join(khung, 'docs', 'input', 'README.md'), 'utf8')).toContain('Đề tạo từ bộ tri thức **Bán hàng**');
  });

  it('nhãn lỗi mẫu AIPSO trong báo cáo khớp nhãn của Build (báo nhóm phát triển)', () => {
    expect(TEMPLATE_TAG).toBe(AIPSO_TEMPLATE_TAG);
  });

  it('S2-95: mục 7 ghi NFR nào có test tự động, NFR nào không kèm lý do', () => {
    const { aipso, khung, r1 } = project();
    const wrap = (data: unknown) => JSON.stringify({ meta: { kind: 'x', owner: 'x', schemaVersion: 1, inputs: {}, hash: 'a'.repeat(64), runId: 'r', producedAt: '2026-12-20T00:00:00.000Z' }, data });
    const nonFunctional = [
      { id: 'NFR-01', category: 'performance', statement: 'Mỗi trang 12 bản ghi', metric: '12' },
      { id: 'NFR-02', category: 'performance', statement: 'Trang chủ tải dưới 2 giây', metric: '2 giây' },
    ];
    writeFileSync(join(aipso, ARTIFACT_PATHS.spec), wrap({ ...f.inputs.spec, nonFunctional }));
    writeFileSync(join(aipso, ARTIFACT_PATHS.tests), wrap({ tests: [{ id: `AT-${r1}-01`, scope: r1, title: 'a' }, { id: `AT-${r1}-90`, scope: r1, title: 'NFR-01 phân trang mặc định 12, tối đa 48' }], dropped: [], uncovered: [] }));
    const bp = { ...f.prevBp, nfrTrace: [{ id: 'NFR-02', statement: '', metric: '', setting: '', value: '', reason: 'Số đo hiệu năng: đo khi build và nghiệm thu, không phải cấu hình' }] };
    writeFileSync(join(khung, 'blueprint.json'), JSON.stringify(bp));
    writeProjectReport(aipso, khung, { copyInputs: false });
    const md = readFileSync(join(khung, PROJECT_REPORT_PATH), 'utf8');
    expect(md).toContain('| NFR có test tự động | NFR-01 |');
    expect(md).toContain('| NFR không có test tự động | NFR-02: Số đo hiệu năng: đo khi build và nghiệm thu, không phải cấu hình |');
  });
});
