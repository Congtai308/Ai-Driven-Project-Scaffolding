import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { assembleBlueprint, ecommerceFixture } from '@aipco/blueprint';
import type { G3Report } from '@aipco/contracts';
import { afterEach, describe, expect, it } from 'vitest';
import type { BuildPart } from '../../assemble/modules';
import { generatePackage } from '../../generate';
import { applyApprovedTheme, approvedMockups, briefPath, buildBrief, readRefs, reqIds, sectionOf, taskBlockOf, writeBuildContext } from './build-context';
import { cleanupTemp, tempDir } from './temp-repo';

afterEach(cleanupTemp);

const TASKS = [
  '# TASKS.md',
  '',
  '## Nền tảng',
  '',
  '- [x] **T01 – Cài và kiểm khung có sẵn**',
  '  - Phụ thuộc: — · Yêu cầu: —',
  '  - Đọc: `docs/STACK.md`',
  '  - Kiểm tra: `npm install`',
  '',
  '## Module',
  '',
  '- [ ] **T04 – Module ordering · 1 trang**',
  '  - Phụ thuộc: T03 · Yêu cầu: R01, R02',
  '  - Vùng sở hữu: `backend/src/modules/ordering/**`',
  '  - Đọc: `docs/API.md#ordering`, `docs/REQUIREMENTS.md#r01--xem-menu`, `docs/REQUIREMENTS.md#r02--chọn-món`, `rules/backend.md`, `docs/BIG.md`, `docs/MISSING.md#x`',
  '  - Kiểm tra: `npm test`',
  '',
  '- [ ] **T05 – Module order-management**',
  '  - Phụ thuộc: T03 · Yêu cầu: R10',
  '  - Đọc: `docs/API.md#order-management`',
  '',
  '## Tích hợp',
].join('\n');

const REQ = [
  '# REQUIREMENTS.md',
  '## 3. Chi tiết',
  '',
  '### R01 – Xem menu',
  '- **Mô tả:** Khách xem món đang bán.',
  '- **Quy tắc nghiệp vụ:**',
  '  - `BR-01` Chỉ món đang bán được hiển thị.',
  '',
  '### R02 – Chọn món',
  '- **Mô tả:** Chọn size.',
  '```md',
  '### Không phải tiêu đề (trong khối code)',
  '```',
  '',
  '### R03 – Khác',
  '- **Mô tả:** Không thuộc T04.',
  '## 4. Phi chức năng',
].join('\n');

const API = ['# API.md', '## ordering', '- `GET /menu`', '### Lỗi', '- 400', '## order-management', '- `POST /auth/login`'].join('\n');

const files: Record<string, string> = {
  'docs/TASKS.md': TASKS,
  'docs/REQUIREMENTS.md': REQ,
  'docs/API.md': API,
  'rules/backend.md': '# Backend\n- Dùng DTO.',
  'docs/BIG.md': `# Big\n${'x'.repeat(7_000)}`,
};
const read = (p: string) => files[p] ?? null;

const part = (key: BuildPart['key'], taskIds: string[], moduleId: string | null = null): BuildPart => ({ key, moduleId, taskIds, dependsOn: [], zone: [], restricted: key.startsWith('mod:') });
const g3 = { status: 'passed', rounds: 0, steps: [{ id: 'install', ok: true, ms: 1, tail: '' }, { id: 'health', ok: true, ms: 1, tail: '' }], fixes: [], patchesApplied: [], designIssue: null } as unknown as G3Report;

describe('áp giao diện M11 lúc build (Agent UX/UI chỉ vẽ, khung không dựng lại)', () => {
  const gen = generatePackage(assembleBlueprint({ ...ecommerceFixture, answers: {}, packVersion: '0.1.0' }));
  const meta = { kind: 'x', owner: 'ux', schemaVersion: 1, inputs: {}, hash: 'x', runId: 'r', producedAt: '2026-12-07T00:00:00.000Z' };
  function setup(final: boolean, css?: string) {
    const root = tempDir();
    const khung = join(root, 'khung');
    for (const p of ['blueprint.json', 'docs/DESIGN.md', 'frontend/src/styles/index.css', 'frontend/src/styles/fonts.ts', 'frontend/package.json']) {
      mkdirSync(join(khung, p, '..'), { recursive: true });
      writeFileSync(join(khung, p), p.endsWith('index.css') && css !== undefined ? css : gen.files.get(p)!);
    }
    const ui = join(root, '.aipso', 'design', 'ui');
    mkdirSync(ui, { recursive: true });
    const direction = { id: 'framed', name: 'Framed sheet', idea: 'Tờ phiếu trắng.', seed: 1, kind: 'app', tokens: { colors: { accent: '#1b6c80', ground: '#f9fbfc' }, font: 'IBM Plex Sans', radius: 8, gap: 24 } };
    writeFileSync(join(ui, 'ui.json'), JSON.stringify({ meta, data: { directions: [direction], recommended: 'framed', reason: 'r', pages: [], chosen: 'framed' } }));
    if (final) writeFileSync(join(ui, 'final.json'), JSON.stringify({ meta, data: { by: 'user', uiHash: 'h' } }));
    return { khung, aipso: join(root, '.aipso') };
  }

  it('đã duyệt: viết lại token ở index.css và DESIGN.md theo hướng đã chọn; phần khác của DESIGN.md giữ nguyên', () => {
    const s = setup(true);
    expect(applyApprovedTheme(s.khung, s.aipso).slice(0, 2)).toEqual(['frontend/src/styles/index.css', 'docs/DESIGN.md']);
    const css = readFileSync(join(s.khung, 'frontend/src/styles/index.css'), 'utf8');
    expect(css).toContain('--color-primary: #1B6C80;');
    expect(css).not.toContain('#F97316');
    const design = readFileSync(join(s.khung, 'docs/DESIGN.md'), 'utf8');
    expect(design).toContain('Framed sheet');
    expect(design).toContain('## 4. Wireframe dạng chữ');
  });

  it('font duyệt ở M11 đóng gói vào khung: đổi gói @fontsource trong package.json và fonts.ts (S2-81)', () => {
    const s = setup(true);
    expect(applyApprovedTheme(s.khung, s.aipso)).toEqual(['frontend/src/styles/index.css', 'docs/DESIGN.md', 'frontend/package.json', 'frontend/src/styles/fonts.ts']);
    const pkg = JSON.parse(readFileSync(join(s.khung, 'frontend/package.json'), 'utf8')) as { dependencies: Record<string, string> };
    expect(Object.keys(pkg.dependencies).filter((d) => d.startsWith('@fontsource/'))).toEqual(['@fontsource/ibm-plex-sans']);
    expect(readFileSync(join(s.khung, 'frontend/src/styles/fonts.ts'), 'utf8')).toContain("import '@fontsource/ibm-plex-sans/400.css';");
    // Chạy lại cùng giao diện: package.json không đổi nên không ghi lại.
    expect(applyApprovedTheme(s.khung, s.aipso)).not.toContain('frontend/package.json');
  });

  it('phong cách SRS: màu đổi ở M11 (input/ui-colors.json) vào index.css; phong cách khác bỏ qua file đó', () => {
    const s = setup(true);
    mkdirSync(join(s.aipso, 'input'), { recursive: true });
    writeFileSync(join(s.aipso, 'input', 'ui-colors.json'), JSON.stringify({ accent: '#00aa55' }));
    applyApprovedTheme(s.khung, s.aipso);
    expect(readFileSync(join(s.khung, 'frontend/src/styles/index.css'), 'utf8')).toContain('--color-primary: #1B6C80;');
    const uiPath = join(s.aipso, 'design', 'ui', 'ui.json');
    type Ui = { chosen: string; directions: { id: string }[] };
    const raw = JSON.parse(readFileSync(uiPath, 'utf8')) as Ui & { data?: Ui };
    const ui = raw.data ?? raw;
    ui.directions.find((d) => d.id === ui.chosen)!.id = 'srs';
    ui.chosen = 'srs';
    writeFileSync(uiPath, JSON.stringify(raw));
    applyApprovedTheme(s.khung, s.aipso);
    expect(readFileSync(join(s.khung, 'frontend/src/styles/index.css'), 'utf8')).toContain('--color-primary: #00AA55;');
  });

  it('chưa duyệt: không đụng khung; index.css người dùng tự viết (không có dấu AIPSO sinh): giữ nguyên', () => {
    const a = setup(false);
    expect(applyApprovedTheme(a.khung, a.aipso)).toEqual([]);
    expect(readFileSync(join(a.khung, 'frontend/src/styles/index.css'), 'utf8')).toContain('#F97316');
    const b = setup(true, ':root { --mine: red; }');
    expect(applyApprovedTheme(b.khung, b.aipso)).toEqual(['docs/DESIGN.md']);
    expect(readFileSync(join(b.khung, 'frontend/src/styles/index.css'), 'utf8')).toBe(':root { --mine: red; }');
  });
});

describe('gói ngữ cảnh build (docs/build/<phần>.md)', () => {
  it('tách task, dòng Đọc, mã requirement; mục markdown theo anchor dừng ở tiêu đề cùng cấp, bỏ qua tiêu đề trong khối code', () => {
    const b = taskBlockOf(TASKS, 'T04')!;
    expect(b.startsWith('- [ ] **T04')).toBe(true);
    expect(b).not.toContain('T05');
    expect(taskBlockOf(TASKS, 'T01')!.startsWith('- [ ] **T01')).toBe(true);
    expect(taskBlockOf(TASKS, 'T99')).toBeNull();
    expect(readRefs(b)).toEqual(['docs/API.md#ordering', 'docs/REQUIREMENTS.md#r01--xem-menu', 'docs/REQUIREMENTS.md#r02--chọn-món', 'rules/backend.md', 'docs/BIG.md', 'docs/MISSING.md#x']);
    expect(reqIds(b)).toEqual(['R01', 'R02']);
    const r02 = sectionOf(REQ, 'r02--chọn-món')!;
    expect(r02).toContain('Chọn size');
    expect(r02).toContain('Không phải tiêu đề');
    expect(r02).not.toContain('R03');
    expect(sectionOf(API, 'ordering')).toContain('### Lỗi');
    expect(sectionOf(API, 'ordering')).not.toContain('POST /auth/login');
    expect(sectionOf(API, 'khong-co')).toBeNull();
  });

  it('test nghiệm thu (S2-83): module thấy test của requirement mình và lệnh tự chạy; tích hợp thấy cả bộ; không có test thì không có mục', () => {
    const tests = [
      { id: 'AT-R01-01', scope: 'R01', level: 'api', title: 'Xem menu đang bán' },
      { id: 'AT-R01-02', scope: 'R01', level: 'e2e', title: 'Trang menu hiện món' },
      { id: 'AT-R10-01', scope: 'R10', level: 'api', title: 'Đổi trạng thái đơn' },
      { id: 'AT-SEC-01', scope: 'SEC', level: 'security', title: 'Thiếu token bị 401' },
    ];
    const md = buildBrief({ part: part('mod:ordering', ['T04'], 'ordering'), tasksMd: TASKS, read, tests });
    expect(md).toContain('## Test nghiệm thu phải đạt');
    expect(md).toContain('- AT-R01-01 Xem menu đang bán');
    expect(md).not.toContain('AT-R10-01');
    expect(md).toContain('npx playwright test --grep "@(R01)\\b"');
    expect(md).toContain('`acceptance/api/r01.api.spec.ts`, `acceptance/e2e/r01.e2e.spec.ts`');
    expect(md).toContain('KHÔNG được sửa');
    const all = buildBrief({ part: { key: 'integration', moduleId: null, taskIds: ['T09'], dependsOn: [], zone: [], restricted: false }, tasksMd: TASKS, read, tests });
    expect(all).toContain('- 4 test.');
    expect(all).toContain('`acceptance/security/sec.sec.spec.ts`');
    expect(buildBrief({ part: part('mod:ordering', ['T04'], 'ordering'), tasksMd: TASKS, read })).not.toContain('Test nghiệm thu');
  });

  it('module: chép đúng mục cần đọc (gồm quy tắc BR), file nhỏ chép cả, file dài và mục không có thì trỏ tới; chỉ trang mẫu của module', () => {
    const md = buildBrief({
      part: part('mod:ordering', ['T04'], 'ordering'),
      tasksMd: TASKS,
      read,
      g3,
      mockups: [
        { path: 'docs/mockups/menu.html', name: 'Xem menu', requirements: ['R01'] },
        { path: 'docs/mockups/admin.html', name: 'Quản trị đơn', requirements: ['R10'] },
      ],
    });
    expect(md).toContain('# Ngữ cảnh build: T04');
    expect(md).toContain('`BR-01` Chỉ món đang bán được hiển thị.');
    expect(md).toContain('- `GET /menu`');
    expect(md).not.toContain('POST /auth/login');
    expect(md).toContain('Dùng DTO.');
    expect(md).not.toContain('xxxxxxxxxx');
    expect(md).toMatch(/Đọc thêm khi cần[\s\S]*`docs\/BIG\.md`/);
    // File không có trong khung: bỏ qua, không trỏ tới chỗ không tồn tại.
    expect(md).not.toContain('- `docs/MISSING.md#x`');
    expect(md).toContain('docs/mockups/menu.html');
    expect(md).not.toContain('docs/mockups/admin.html');
    // Tiêu đề trong phần trích hạ cấp, không chen vào cấu trúc gói; không nói về G3 ở phần module.
    expect(md).toContain('#### R01 – Xem menu');
    // Khung cũ chưa có BR trong REQUIREMENTS.md: lấy từ Mô hình nghiệp vụ, đúng quy tắc của phần này, không lặp quy tắc đã có.
    const rules = [
      { code: 'BR-01', statement: 'Chỉ món đang bán được hiển thị.', requirements: ['R01'] },
      { code: 'BR-07', statement: 'Mỗi dòng tối đa 10 ly.', requirements: ['R02'] },
      { code: 'BR-09', statement: 'Chỉ quản trị đổi trạng thái.', requirements: ['R10'] },
    ];
    const withRules = buildBrief({ part: part('mod:ordering', ['T04'], 'ordering'), tasksMd: TASKS, read, rules });
    expect(withRules).toContain('## Quy tắc nghiệp vụ (Mô hình nghiệp vụ)');
    expect(withRules).toContain('- `BR-07` Mỗi dòng tối đa 10 ly. (R02)');
    expect(withRules).not.toContain('BR-09');
    expect(withRules.match(/BR-01/g)).toHaveLength(1);
    expect(md).not.toContain('Khung đã chạy được');
    // Tất định.
    expect(buildBrief({ part: part('mod:ordering', ['T04'], 'ordering'), tasksMd: TASKS, read, g3, mockups: [] })).toBe(buildBrief({ part: part('mod:ordering', ['T04'], 'ordering'), tasksMd: TASKS, read, g3, mockups: [] }));
  });

  it('nền tảng: báo khung đã qua G3, không cài lại; mọi trang mẫu', () => {
    const md = buildBrief({ part: part('foundation', ['T01']), tasksMd: TASKS, read, g3, mockups: [{ path: 'docs/mockups/admin.html', name: 'Quản trị', requirements: ['R10'] }] });
    expect(md).toContain('Khung đã chạy được (G3 đạt)');
    expect(md).toContain('install, health đều đạt');
    expect(md).toContain('KHÔNG cài lại');
    expect(md).toContain('docs/mockups/admin.html');
    expect(buildBrief({ part: part('foundation', ['T01']), tasksMd: TASKS, read, g3: { ...g3, status: 'failed' } })).not.toContain('G3 đạt');
  });

  it('writeBuildContext: chép trang mẫu của hướng đã duyệt (cả khi chưa duyệt thì không), ghi gói từng phần', () => {
    const root = tempDir();
    const khung = join(root, 'khung');
    const aipso = join(root, '.aipso');
    for (const [p, c] of Object.entries(files)) {
      mkdirSync(join(khung, p, '..'), { recursive: true });
      writeFileSync(join(khung, p), c);
    }
    const ui = join(aipso, 'design', 'ui');
    mkdirSync(join(ui, 'mockups', 'framed'), { recursive: true });
    mkdirSync(join(ui, 'mockups', 'other'), { recursive: true });
    // Thẻ prototype (chỉ để bấm thử ở M11) không chép sang khung.
    writeFileSync(join(ui, 'mockups', 'framed', 'menu.html'), '<main>menu</main><script src="proto.js" data-aipso-proto></script>');
    writeFileSync(join(ui, 'mockups', 'other', 'menu.html'), '<main>khác</main>');
    // Bộ nhận diện của hướng đã chọn (S2-80): shared.css, logo.svg đi cùng mockup; của hướng khác thì không.
    writeFileSync(join(ui, 'mockups', 'framed', 'shared.css'), ':root{--accent:#a33}');
    writeFileSync(join(ui, 'mockups', 'framed', 'logo.svg'), '<svg/>');
    writeFileSync(join(ui, 'mockups', 'other', 'shared.css'), ':root{--accent:#000}');
    // Lớp giao diện chung và hình minh họa mà trang mẫu link tới cũng phải đi cùng (L-54).
    for (const f of ['skin.css', 'skin.js', 'logo-dark.svg']) writeFileSync(join(ui, 'mockups', 'framed', f), f);
    mkdirSync(join(ui, 'mockups', 'framed', 'art'), { recursive: true });
    writeFileSync(join(ui, 'mockups', 'framed', 'art', 'key.svg'), '<svg/>');
    const meta = { kind: 'ui', owner: 'ux', schemaVersion: 1, inputs: {}, hash: 'x', runId: 'r', producedAt: '2026-12-07T00:00:00.000Z' };
    writeFileSync(join(ui, 'ui.json'), JSON.stringify({ meta, data: { chosen: 'framed', pages: [
      { id: 'menu', name: 'Xem menu', direction: 'framed', html: 'mockups/framed/menu.html' },
      { id: 'menu', name: 'Xem menu', direction: 'other', html: 'mockups/other/menu.html' },
      { id: 'evil', name: 'x', direction: 'framed', html: '../../../secret.html' },
    ] } }));
    writeFileSync(join(ui, 'brief.json'), JSON.stringify({ meta, data: { pages: [{ id: 'menu', name: 'Xem menu', requirements: ['R01'] }] } }));
    // Chưa duyệt (chưa có final.json): không chép.
    expect(approvedMockups(aipso)).toEqual([]);
    writeFileSync(join(ui, 'final.json'), JSON.stringify({ meta, data: { by: 'user', uiHash: 'h' } }));
    const parts = [{ part: part('foundation', ['T01']), dir: '_foundation' }, { part: part('mod:ordering', ['T04'], 'ordering'), dir: 'ordering' }];
    const written = writeBuildContext({ khung, aipsoDir: aipso, parts, g3 });
    expect(written).toEqual(['docs/mockups/menu.html', 'docs/mockups/shared.css', 'docs/mockups/skin.css', 'docs/mockups/skin.js', 'docs/mockups/logo.svg', 'docs/mockups/logo-dark.svg', 'docs/mockups/art/key.svg', briefPath('_foundation'), briefPath('ordering')]);
    expect(readFileSync(join(khung, 'docs/mockups/shared.css'), 'utf8')).toBe(':root{--accent:#a33}');
    expect(readFileSync(join(khung, 'docs/mockups/menu.html'), 'utf8')).toBe('<main>menu</main>');
    expect(readFileSync(join(khung, 'docs/build/ordering.md'), 'utf8')).toContain('docs/mockups/menu.html` : Xem menu (R01)'.replace('` :', '`:'));
  });
});
