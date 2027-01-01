import { assembleBlueprint, ecommerceFixture } from '@aipco/blueprint';
import { MockProvider } from '@aipco/llm';
import { describe, expect, it } from 'vitest';
import { generatePackage } from './generate';
import { analyzeProject, buildPackage, designProject, mockResponses } from './pipeline';
import { sha256 } from './util';
import { validateBlueprint, validatePackage } from './validate';
import { grepTag, mentionsId } from './util';

const bp = assembleBlueprint({ ...ecommerceFixture, answers: {}, packVersion: '0.1.0' });

describe('golden: web bán hàng (S1)', () => {
  const result = generatePackage(bp);

  it('validator không có lỗi', () => {
    expect(result.report.issues.filter((i) => i.severity === 'error')).toEqual([]);
    expect(result.report.ok).toBe(true);
  });

  it('tất định – sinh 2 lần ra cùng nội dung', () => {
    const again = generatePackage(bp);
    expect([...again.files.entries()]).toEqual([...result.files.entries()]);
  });

  it('.gitignore chặn file upload (ảnh do test, server tạo ra không thành file ngoài vùng sở hữu, kéo thêm vòng sửa build)', () => {
    expect(result.files.get('.gitignore')!.split('\n')).toContain('backend/uploads/');
  });

  it('checksum .lock khớp từng file test', () => {
    const lock = JSON.parse(result.files.get('acceptance/.lock')!) as { files: Record<string, string> };
    expect(Object.keys(lock.files)).toContain('playwright.config.ts');
    for (const [p, h] of Object.entries(lock.files)) expect(sha256(result.files.get(p)!)).toBe(h);
  });

  it('task được sắp theo phụ thuộc và phủ mọi yêu cầu', () => {
    const ids = result.tasks.map((t) => t.id);
    expect(ids[0]).toBe('T01');
    for (const r of bp.requirements) expect(result.tasks.some((t) => t.scopes.includes(r.id))).toBe(true);
  });

  it('TASKS.md, PROMPT.md theo module: có vùng sở hữu, không còn làn và subagent backend/frontend', () => {
    const tasksMd = result.files.get('docs/TASKS.md')!;
    expect(tasksMd).toContain('Vùng sở hữu');
    expect(tasksMd).not.toMatch(/Làn/);
    const prompt = result.files.get('PROMPT.md')!;
    expect(prompt).not.toMatch(/backend-dev|frontend-dev|làn/i);
    expect(prompt).toContain('module-dev');
    expect(result.files.has('.claude/agents/module-dev.md')).toBe(true);
    expect(result.files.has('.claude/agents/backend-dev.md')).toBe(false);
    expect(result.files.get('PROCESS.md')).not.toMatch(/Hoàn thành backend|Hoàn thành frontend/);
  });

  it('PROMPT.md ngắn và trỏ tới TASKS', () => {
    const prompt = result.files.get('PROMPT.md')!;
    expect(prompt).toContain('docs/TASKS.md');
    expect(result.report.stats.promptTokensApprox).toBeLessThan(1500);
  });

  it('cài đặt một lệnh (R-ENV-6): setup.ps1 có BOM, setup.sh, devcontainer, deny hợp lệ', () => {
    expect(result.files.get('scripts/setup.ps1')!.charCodeAt(0)).toBe(0xfeff);
    expect(result.files.get('scripts/setup.sh')!.startsWith('#!/usr/bin/env bash')).toBe(true);
    const dc = JSON.parse(result.files.get('.devcontainer/devcontainer.json')!) as { containerEnv: Record<string, string> };
    expect(dc.containerEnv.AIPSO_DEVCONTAINER).toBe('1');
    const settings = JSON.parse(result.files.get('.claude/settings.json')!) as { permissions: { deny: string[] } };
    expect(settings.permissions.deny.some((d) => d.startsWith('Write('))).toBe(false);
    expect(JSON.parse(result.files.get('package.json')!).scripts['db:up']).toBe('node scripts/db-up.mjs');
    expect(result.files.get('PROMPT.md')).toContain('npm run doctor -- --fix');
  });

  it('frontend đọc .env ở gốc khung (VITE_API_URL): vite.config có envDir ".."', () => {
    expect(result.files.get('frontend/vite.config.ts')).toMatch(/envDir: '\.\.'/);
    expect(result.files.get('.env.example')).toContain('VITE_API_URL=');
  });

  it('bundle chính < 300 kB: React và router tách chunk riêng (thư viện tải sau như sonner vẫn tải sau)', () => {
    const vite = result.files.get('frontend/vite.config.ts')!;
    expect(vite).toContain('codeSplitting');
    expect(vite).toContain("name: 'react'");
    expect(vite).toContain("name: 'router'");
    expect(vite).not.toContain("name: 'vendor'");
  });

  it('giao diện duyệt ở M11 thay token preset ở DESIGN.md và index.css; quy tắc BR vào REQUIREMENTS.md; validator vẫn sạch', () => {
    const r1 = bp.requirements[0]!.id;
    const custom = assembleBlueprint({
      ...ecommerceFixture,
      answers: {},
      packVersion: '0.1.0',
      theme: { name: 'Framed sheet', idea: 'Tờ phiếu trắng, một màu nhấn xanh.', colors: { ground: '#f9fbfc', surface: '#ffffff', border: '#e8eaec', text: '#131416', muted: '#5d5f60', accent: '#1b6c80', positive: '#1e7b4f', negative: '#c4242a' }, font: 'IBM Plex Sans', radius: 8 },
      extra: { businessRules: [{ code: 'BR-01', statement: 'Chỉ món đang bán được hiển thị.', requirements: [r1] }] },
    });
    const g = generatePackage(custom);
    expect(g.report.issues.filter((i) => i.severity === 'error')).toEqual([]);
    const css = g.files.get('frontend/src/styles/index.css')!;
    expect(css).toContain('--color-primary: #1B6C80;');
    expect(css).toContain('--color-primary-hover: #185F71;');
    expect(css).toContain('--font-sans: "IBM Plex Sans", system-ui, sans-serif;');
    // Font duyệt ở M11 được đóng gói: package.json và fonts.ts theo đúng font đó (S2-81).
    expect(JSON.parse(g.files.get('frontend/package.json')!).dependencies['@fontsource/ibm-plex-sans']).toBe('5.3.1');
    expect(g.files.get('frontend/src/styles/fonts.ts')).toContain("import '@fontsource/ibm-plex-sans/600.css';");
    expect(css).toContain('--color-on-primary: #FFFFFF;');
    // Agent UX/UI không đặt warning: lấy màu của preset, token luôn đủ.
    expect(css).toMatch(/--color-warning: #[0-9A-F]{6};/);
    const design = g.files.get('docs/DESIGN.md')!;
    expect(design).toContain('Framed sheet');
    expect(design).toContain('docs/mockups/');
    expect(design).not.toContain('#F97316');
    const req = g.files.get('docs/REQUIREMENTS.md')!;
    expect(req).toContain('`BR-01` Chỉ món đang bán được hiển thị.');
    expect(req).toContain('## 4b. Quy tắc nghiệp vụ');
    // Gói CLI (không có theme, không BR) giữ nguyên: preset, không mục quy tắc.
    expect(result.files.get('docs/REQUIREMENTS.md')).not.toContain('Quy tắc nghiệp vụ');
    expect(result.files.get('frontend/src/styles/index.css')).toContain('#F97316');
  });

  it('chèn lưu ý phiên bản vào skill', () => {
    expect(result.files.get('.claude/skills/crud-module/SKILL.md')).toContain('Prisma 7');
    expect(result.files.get('.claude/skills/crud-module/SKILL.md')).not.toContain('VERSION_NOTES');
  });

  it('validator bắt tham chiếu anchor sai', () => {
    const broken = new Map(result.files);
    broken.set('PROMPT.md', `${broken.get('PROMPT.md')}\nXem \`docs/API.md#khong-co\`\n`);
    const issues = validatePackage(broken, result.tasks, bp, result.pack);
    expect(issues.some((i) => i.check === 'prompt-anchor')).toBe(true);
  });

  it('đề không có module auth (quán cà phê không đăng nhập): mẫu không tham chiếu anchor không tồn tại (lỗi L-03)', () => {
    const ren = (id: string) => (id === 'auth' ? 'tai-khoan' : id);
    const noAuth = { ...bp, modules: bp.modules.map((m) => ({ ...m, id: ren(m.id) })), endpoints: bp.endpoints.map((e) => ({ ...e, module: ren(e.module) })) };
    const anchors = generatePackage(noAuth).report.issues.filter((i) => i.check === 'prompt-anchor');
    expect(anchors).toEqual([]);
  });

  it('từ chối stack chưa khóa (R-LOCK)', () => {
    expect(() => generatePackage({ ...bp, stack: { ...bp.stack, locked: false } })).toThrow(/khóa/);
  });
});

describe('pipeline mock end-to-end', () => {
  it('analyze → design → build không lỗi', async () => {
    const deps = { provider: new MockProvider(mockResponses('ecommerce')) };
    const analysis = await analyzeProject(deps, ecommerceFixture.input);
    const design = await designProject(deps, { input: ecommerceFixture.input, analysis, answers: { Q1: 'Mock (luôn thành công)' } });
    expect(design.blueprint.stack.locked).toBe(true);
    const out = await buildPackage(design.blueprint);
    expect(out.report.ok).toBe(true);
  });

  it('tắt Test Agent: không gọi test, gói vẫn 0 lỗi, PROMPT/TASKS không đòi chạy nghiệm thu', async () => {
    const provider = new MockProvider(mockResponses('ecommerce'));
    const agents: string[] = [];
    const deps = { provider, onStep: (s: { agent: string }) => { agents.push(s.agent); } };
    const analysis = await analyzeProject(deps, ecommerceFixture.input);
    const design = await designProject(deps, { input: ecommerceFixture.input, analysis, answers: {} }, { testAgent: false });
    expect(agents.some((a) => a.startsWith('test'))).toBe(false);
    expect(design.blueprint.tests).toEqual([]);
    const out = await buildPackage(design.blueprint);
    expect(out.report.issues.filter((i) => i.severity === 'error')).toEqual([]);
    const prompt = out.files.get('PROMPT.md')!;
    const tasks = out.files.get('docs/TASKS.md')!;
    expect(prompt).not.toMatch(/npm run acceptance/);
    expect(tasks).not.toMatch(/playwright test|npm run acceptance/);
    expect(out.files.get('docs/TESTING.md')).toMatch(/Test Agent đang tắt/);
  });
});

describe('đăng ký tài khoản chỉ bắt buộc khi đề có khách tự tạo tài khoản', () => {
  const noRegister = (b: typeof bp) => ({
    ...b,
    endpoints: b.endpoints.filter((e) => e.path !== b.auth.registerEndpoint),
    tests: b.tests.filter((t) => !t.steps.some((s) => 'as' in s && s.as === 'new')),
  });
  const registerIssue = (b: typeof bp) => validateBlueprint(b).filter((i) => i.message.includes('endpoint đăng ký'));

  it('đề chỉ có nhân viên được quán cấp tài khoản (Cà Phê Mộc): không đòi POST /auth/register', () => {
    const staffOnly = noRegister({ ...bp, roles: [{ id: 'STAFF', name: 'Nhân viên quầy', description: '', kind: 'staff' as const }] });
    expect(registerIssue(staffOnly)).toEqual([]);
  });

  it('đề có vai trò khách hàng có tài khoản: vẫn đòi', () => {
    expect(registerIssue(noRegister(bp))).toHaveLength(1);
  });
});

describe('health check kiểm PostgreSQL (G3 chạy thật)', () => {
  const files = generatePackage(bp).files;
  it('health kiểm PostgreSQL bằng SELECT 1, DB lỗi thì 503', () => {
    const ctrl = files.get('backend/src/health/health.controller.ts')!;
    expect(files.get('backend/src/health/health.service.ts')).toContain('SELECT 1');
    expect(files.get('backend/src/app.module.ts')).toContain('providers: [HealthService]');
    expect(ctrl).toContain('ServiceUnavailableException');
    const spec = files.get('backend/src/health/health.controller.spec.ts')!;
    expect(spec).toContain("db: 'ok'");
    expect(spec).toContain("db: 'down'");
  });

  it('Jest của backend hiểu import đuôi .js của Prisma Client 7 (test service dùng PrismaService)', () => {
    const jest = JSON.parse(files.get('backend/package.json')!).jest;
    expect(jest.moduleNameMapper).toEqual({ '^(\\.{1,2}/.*)\\.js$': '$1' });
  });

  it('S2-93: G3/G4 chạy lint → typecheck → build → test không làm lại việc đã làm: tsc, eslint có bộ nhớ đệm dùng chung; prisma generate bỏ qua khi schema không đổi', () => {
    const fe = JSON.parse(files.get('frontend/package.json')!).scripts;
    const be = JSON.parse(files.get('backend/package.json')!).scripts;
    const tsc = 'tsc -p tsconfig.json --noEmit --incremental --tsBuildInfoFile .cache/tsc.tsbuildinfo';
    // typecheck và build của frontend dùng cùng một tsbuildinfo: build sau typecheck gần như không tốn thời gian.
    expect(fe.typecheck).toBe(tsc);
    expect(fe.build).toBe(`${tsc} && vite build`);
    for (const s of [fe, be]) expect(s.lint).toBe('eslint . --cache --cache-location .cache/eslint/');
    for (const k of ['typecheck', 'build', 'test', 'dev']) expect(be[k]).toMatch(/^node \.\.\/scripts\/prisma-generate\.mjs && /);
    expect(be.typecheck).toBe(`node ../scripts/prisma-generate.mjs && ${tsc}`);
    expect(files.get('scripts/prisma-generate.mjs')).toContain('prisma/build/index.js');
    expect(files.get('.gitignore')!.split('\n')).toContain('.cache/');
  });
});

describe('gói giao diện của khung (S2-81)', () => {
  const result = generatePackage(bp);
  const file = (p: string) => result.files.get(p) ?? '';

  it('component dùng chung kiểu shadcn/ui, icon lucide-react, thông báo sonner, đủ bản chốt trong package.json', () => {
    for (const c of ['button', 'input', 'textarea', 'select', 'checkbox', 'label', 'field', 'card', 'badge', 'table', 'dialog', 'tabs', 'dropdown-menu', 'skeleton', 'empty-state', 'toaster']) {
      expect(result.files.has(`frontend/src/components/ui/${c}.tsx`), c).toBe(true);
    }
    expect(file('frontend/src/lib/cn.ts')).toContain('twMerge');
    const pkg = JSON.parse(file('frontend/package.json')) as { dependencies: Record<string, string> };
    for (const d of ['radix-ui', 'class-variance-authority', 'clsx', 'tailwind-merge', 'lucide-react', 'sonner']) expect(pkg.dependencies[d], d).toMatch(/^\d+\.\d+\.\d+$/);
    expect(file('frontend/src/main.tsx')).toContain('<Toaster');
  });

  it('font tiếng Việt đóng gói (@fontsource, không gọi Google Fonts), đúng font của giao diện; STACK.md chỉ in font đang dùng', () => {
    const pkg = JSON.parse(file('frontend/package.json')) as { dependencies: Record<string, string> };
    const fonts = Object.keys(pkg.dependencies).filter((d) => d.startsWith('@fontsource/'));
    expect(fonts).toEqual(['@fontsource/inter']);
    expect(file('frontend/src/styles/fonts.ts')).toContain("import '@fontsource/inter/400.css';");
    expect(file('frontend/src/styles/fonts.ts')).toContain("import '@fontsource/inter/700.css';");
    expect(file('frontend/src/main.tsx')).toContain("import './styles/fonts';");
    expect(file('frontend/src/styles/index.css')).toContain('--font-sans: "Inter", system-ui, sans-serif;');
    expect(file('docs/STACK.md')).toContain('@fontsource/inter');
    expect(file('docs/STACK.md')).not.toContain('@fontsource/lora');
  });

  it('màu chữ trên nút chính (--color-on-primary) đủ tương phản với màu nhấn', () => {
    expect(file('frontend/src/styles/index.css')).toMatch(/--color-on-primary: #(FFFFFF|111111);/);
  });
});

describe('đề từ 100 requirement (L-48)', () => {
  // R20 trở lên đổi thành R1xx: có cả R10 lẫn R110, cách so mã theo tiền tố sẽ lộ ngay.
  const big = JSON.parse(JSON.stringify(ecommerceFixture).replace(/\bR(2\d|3\d|4\d)\b/g, 'R1$1')) as typeof ecommerceFixture;

  it('dựng khung và test nghiệm thu như thường, Validator 0 lỗi', () => {
    const g = generatePackage(assembleBlueprint({ ...big, answers: {}, packVersion: '0.1.0' }));
    expect(g.report.issues.filter((i) => i.severity === 'error')).toEqual([]);
    expect(g.files.get('docs/REQUIREMENTS.md')).toContain('R141');
    expect([...g.files.keys()].some((p) => p.startsWith('acceptance/') && p.includes('r141.'))).toBe(true);
  });

  it('R10 không khớp R100; grep của đề lớn có ranh giới', () => {
    expect(mentionsId('R100 thiếu test', 'R10')).toBe(false);
    expect(mentionsId('AT-R10-01 sai', 'R10')).toBe(true);
    expect(new RegExp(grepTag(['R10'], 212)).test('@R100')).toBe(false);
    expect(grepTag(['R10', 'R11'])).toBe('@R10|@R11');
  });
});

describe('phần nền để web chạy thật (S2-144)', () => {
  const files = generatePackage(bp).files;
  const file = (p: string) => files.get(p) ?? '';

  it('API nén dữ liệu trả về và gắn header bảo mật, thư viện nén có bản chốt', () => {
    const main = file('backend/src/main.ts');
    expect(main).toContain('app.use(compression(');
    expect(main).toContain('app.use(securityHeaders)');
    expect(main).toContain("app.disable('x-powered-by')");
    expect(file('backend/src/common/security-headers.ts')).toContain('X-Content-Type-Options');
    const pkg = JSON.parse(file('backend/package.json')) as { dependencies: Record<string, string>; devDependencies: Record<string, string> };
    expect(pkg.dependencies.compression).toMatch(/^\d+\.\d+\.\d+$/);
    expect(pkg.devDependencies['@types/compression']).toMatch(/^\d+\.\d+\.\d+$/);
    expect(file('frontend/vite.config.ts')).toContain('X-Frame-Options');
  });

  it('giao diện nhớ dữ liệu ngắn hạn, đổi tài khoản thì xóa; trang lỗi không làm trắng màn hình', () => {
    expect(file('frontend/src/lib/query.ts')).toContain('staleTime: 15_000');
    expect(file('rules/frontend.md')).toContain('queryClient.clear()');
    expect(file('frontend/src/components/error-screen.tsx')).toContain('data-testid="error-screen"');
    const router = file('frontend/src/router.tsx');
    expect(router).toContain("import { ErrorScreen } from './components/error-screen';");
    expect(router.match(/errorElement: <ErrorScreen \/>/g)).toHaveLength(bp.pages.length);
  });
});

describe('phần khung còn thiếu (S2-145)', () => {
  const files = generatePackage(bp).files;
  const file = (p: string) => files.get(p) ?? '';

  it('có sẵn phân trang mà rule và skill nhắc tới; không còn nhắc hàm không tồn tại', () => {
    const code = file('backend/src/common/pagination.ts');
    expect(code).toContain('export class PaginationQueryDto');
    expect(code).toContain('export function pageArgs');
    expect(code).toContain('appConfig.pageSizeMax');
    for (const doc of ['rules/backend.md', '.claude/skills/crud-module/SKILL.md']) {
      expect(file(doc), doc).toContain('pageArgs');
      expect(file(doc), doc).not.toContain('paginate(');
    }
  });

  it('trang đang tải có hiệu ứng, có biểu tượng tab và mô tả trang (thoát ký tự), tin proxy nội bộ', () => {
    expect(file('frontend/src/main.tsx')).toContain('<Suspense fallback={<PageLoading />}>');
    expect(file('frontend/src/components/page-loading.tsx')).toContain('role="status"');
    expect(file('frontend/index.html')).toContain('href="/favicon.svg"');
    expect(file('frontend/public/favicon.svg')).toMatch(/^<svg [^>]*viewBox/);
    const quoted = generatePackage({ ...bp, project: { ...bp.project, summary: 'Web "xịn" <b> & rẻ' } }).files.get('frontend/index.html');
    expect(quoted).toContain('<meta name="description" content="Web &quot;xịn&quot; &lt;b> &amp; rẻ" />');
    expect(file('backend/src/main.ts')).toContain("app.set('trust proxy', 'loopback, uniquelocal')");
  });
});
