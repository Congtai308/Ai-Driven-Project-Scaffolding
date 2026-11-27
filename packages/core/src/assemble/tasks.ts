import type { Blueprint, Module } from '@aipco/blueprint';
import type { ComposedPack } from '../packs';
import { pageAnchor } from '../render/docs';
import { anchor, grepTag, uniq } from '../util';

export interface Task {
  id: string;
  key: string;
  phase: 'Nền tảng' | 'Backend' | 'Frontend' | 'Tích hợp' | 'Hoàn thiện';
  /** Làn chạy song song: main = agent chính; backend/frontend = subagent (.claude/agents) */
  lane: 'main' | 'backend' | 'frontend';
  title: string;
  deps: string[];
  scopes: string[];
  read: string[];
  skill?: string;
  done: string[];
  verify: string;
  milestone?: 'backend' | 'frontend';
}

/** Prompt Fragment: mỗi phần của blueprint đóng góp task; Assembler sắp theo phụ thuộc (PROMPT-ASSEMBLY.md). */
export function buildTasks(bp: Blueprint, pack: ComposedPack): Task[] {
  const tasks: Omit<Task, 'id'>[] = [];
  const allScopes = bp.requirements.map((r) => r.id);
  const reqAnchor = (id: string) => {
    const r = bp.requirements.find((x) => x.id === id);
    return r ? `docs/REQUIREMENTS.md#${anchor(`${r.id} – ${r.title}`)}` : 'docs/REQUIREMENTS.md';
  };

  /* ---------------- Nền tảng */
  const scaffolded = Boolean(pack.scaffold);
  tasks.push({
    key: 'init', phase: 'Nền tảng', lane: 'main', title: scaffolded ? 'Cài và kiểm khung có sẵn' : 'Khởi tạo monorepo', deps: [], scopes: [],
    read: ['docs/STRUCTURE.md', 'docs/STACK.md', 'rules/general.md'],
    done: scaffolded
      ? [
        '`npm install` thành công (không `--force` / `--legacy-peer-deps`); không đổi phiên bản trong các `package.json`',
        `\`.env\` từ \`.env.example\`; \`npm run db:up\` bật được DB; \`npx playwright install chromium\` đã chạy`,
        `\`npm run dev:all\`: FE :${pack.ports.frontend} hiển thị trang rỗng; BE :${pack.ports.backend} trả \`GET /api/health\` → \`{ "status": "ok" }\``,
        ...(pack.taskHints.init ? [pack.taskHints.init] : []),
        'Commit `package-lock.json` ngay sau task này',
      ]
      : [
        'npm workspaces `frontend`, `backend`; cài **đúng** phiên bản `docs/STACK.md` (`--save-exact`)',
        'Mỗi workspace có script `dev`, `build`, `lint`, `typecheck`' + ' (backend thêm `test`, `db:reset`, `db:reseed`) – root `package.json` đã gọi sẵn các script này',
        `\`.env\` từ \`.env.example\`; \`npm run db:up\` bật được DB; \`npx playwright install chromium\` đã chạy`,
        `FE trống chạy :${pack.ports.frontend}; BE trống chạy :${pack.ports.backend} trả \`GET /api/health\` → \`{ "status": "ok" }\``,
        ...(pack.taskHints.init ? [pack.taskHints.init] : []),
        'Commit lockfile ngay sau task này',
      ],
    verify: pack.taskCommands.init,
  });
  tasks.push({
    key: 'schema', phase: 'Nền tảng', lane: 'main', title: scaffolded ? 'Migration đầu tiên' : 'Schema + migration', deps: ['init'], scopes: allScopes,
    read: [`docs/DATABASE.md#${anchor('2. Bảng')}`, 'rules/database.md', `docs/STACK.md#${anchor('Lưu ý phiên bản (đúng / sai)')}`],
    done: [
      `Đủ ${bp.entities.length} model (${bp.entities.map((e) => e.name).join(', ')}) và ${bp.enums.length} enum đúng tuyệt đối DATABASE.md`,
      ...(pack.taskHints.schema ? [pack.taskHints.schema] : []),
      'Migration đầu tiên tạo được',
    ],
    verify: pack.taskCommands.schema,
  });
  tasks.push({
    key: 'seed', phase: 'Nền tảng', lane: 'main', title: 'Seed + db:reset + db:reseed', deps: ['schema'], scopes: [],
    read: [`docs/DATABASE.md#${anchor('4. Seed (BẮT BUỘC đúng – test nghiệm thu phụ thuộc)')}`],
    done: [
      'Seed đúng tuyệt đối mục Seed (cả id)',
      ...(pack.taskHints.seed ? [pack.taskHints.seed] : []),
      'Có cả `db:reset` và `db:reseed`; chạy lại nhiều lần ra cùng dữ liệu, cùng id. **Không tự chạy `db:reset`** (Prisma chặn AI agent; không điền hộ sự đồng ý) – kiểm bằng `db:migrate` + `db:reseed`',
    ],
    verify: pack.taskCommands.seed,
  });

  /* ---------------- Backend: sắp module theo dependsOn */
  const publicModules = bp.modules.filter((m) => !m.internal && bp.endpoints.some((e) => e.module === m.id));
  const internal = bp.modules.filter((m) => m.internal);
  const ordered = topoModules(publicModules, bp.modules);
  const attach = new Map<string, Module[]>();
  for (const im of internal) {
    const host = ordered.find((m) => m.dependsOn.includes(im.id)) ?? ordered.find((m) => m.entities.some((e) => im.entities.includes(e))) ?? ordered[0]!;
    attach.set(host.id, [...(attach.get(host.id) ?? []), im]);
  }
  // mỗi scope gán test API cho module CUỐI (theo thứ tự) có scope đó
  const lastModuleOf = new Map<string, string>();
  for (const m of ordered) for (const s of m.requirements) lastModuleOf.set(s, m.id);
  // SEC chạm mọi module → chỉ chạy ở mốc backend
  const apiScopes = new Set(bp.tests.filter((t) => t.level !== 'e2e' && t.scope !== 'SEC').map((t) => t.scope));

  for (const m of ordered) {
    const eps = bp.endpoints.filter((e) => e.module === m.id);
    const extra = attach.get(m.id) ?? [];
    const myScopes = uniq([...m.requirements, ...extra.flatMap((x) => x.requirements)]).filter((s) => lastModuleOf.get(s) === m.id && apiScopes.has(s));
    const deps = uniq(['seed', ...m.dependsOn.filter((d) => publicModules.some((p) => p.id === d)).map((d) => `be:${d}`)]);
    const isAuth = m.id === bp.auth.loginEndpoint.split('/')[1];
    tasks.push({
      key: `be:${m.id}`, phase: 'Backend', lane: 'backend',
      title: `Module ${m.id}${extra.length ? ` (+ ${extra.map((x) => x.id).join(', ')})` : ''}`,
      deps, scopes: uniq([...m.requirements, ...extra.flatMap((x) => x.requirements)]),
      read: uniq([
        `docs/API.md#${anchor(m.id)}`,
        ...m.requirements.filter((r) => r !== 'SEC').map(reqAnchor),
        'rules/backend.md',
        ...(isAuth || m.requirements.includes('SEC') ? ['rules/security.md'] : []),
      ]),
      skill: isAuth ? 'auth-jwt' : 'crud-module',
      done: [
        `Endpoint: ${eps.map((e) => `\`${e.method} ${e.path}\``).join(', ')}`,
        ...extra.map((x) => `Module nội bộ \`${x.id}\`: ${x.responsibility}`),
        ...[...m.transactions, ...extra.flatMap((x) => x.transactions)].map((t) => `Transaction: ${t}`),
        'Mọi lỗi trong API.md đúng mã + nguyên văn; unit test service cho mỗi edge case',
      ],
      verify: myScopes.length
        ? `${pack.taskCommands.beModule} && npx playwright test acceptance/api acceptance/security --grep "${grepTag(myScopes)}"`
        : pack.taskCommands.beModule,
    });
  }
  const lastBe = tasks[tasks.length - 1]!;
  lastBe.milestone = 'backend';
  const hasTests = bp.tests.length > 0;
  if (hasTests) lastBe.verify = `${pack.taskCommands.beModule} && npx playwright test acceptance/api acceptance/security`;

  /* ---------------- Frontend */
    const core = bp.pages.filter((p) => p.group === 'core');
  tasks.push({
    key: 'fe:shell', phase: 'Frontend', lane: 'frontend', title: 'Khung frontend', deps: ['seed'], scopes: [],
    read: ['docs/DESIGN.md', `docs/FRONTEND.md#${anchor('1. Thành phần chung')}`, `docs/FRONTEND.md#${anchor('2. Route')}`, 'rules/frontend.md'],
    skill: 'frontend-page',
    done: [
      'Token `@theme` theo DESIGN.md; đủ component `ui/` trong DESIGN.md mục 3; layout shop/admin/auth',
      'Header + toast + hộp xác nhận + EmptyState đúng testid ở FRONTEND.md mục 1',
      ...(scaffolded
        ? [
          '`src/router.tsx` + trang rỗng đã có sẵn: hoàn thiện `auth/Guard.tsx` (kiểm quyền theo FRONTEND.md mục 1 + bọc layout) và AuthProvider/useAuth',
          '`lib/api.ts` đã có instance + `apiError`: thêm interceptor refresh 1 lần; `lib/format.ts` đã có `formatVND`, `formatDate` – dùng lại, không viết lại',
        ]
        : [
          'Router khai báo **đủ mọi route** trong FRONTEND.md mục 2 với guard `RequireAuth`/`RequireRole` (trang chưa làm hiển thị khung trống có tiêu đề)',
          'Client API + interceptor refresh; `formatVND`, `formatDate`',
        ]),
      ...core.map((p) => `Trang \`${p.route}\`: ${p.name}`),
    ],
    verify: pack.taskCommands.feShell,
  });
  const groups = uniq(bp.pages.filter((p) => p.group !== 'core').map((p) => p.group));
  const e2eScopes = new Set(bp.tests.filter((t) => t.level === 'e2e').map((t) => t.scope));
  const feKeys: string[] = [];
  const integration: Array<{ g: string; scopes: string[]; beDeps: string[] }> = [];
  // Nhóm trang lớn tách thành phần ≤ 3 trang để mỗi task vừa một lượt làm việc
  const chunks: Array<{ g: string; key: string; pages: typeof bp.pages }> = [];
  for (const g of groups) {
    const all = bp.pages.filter((p) => p.group === g);
    const n = Math.ceil(all.length / 3);
    if (all.length <= 4) chunks.push({ g, key: g, pages: all });
    else for (let i = 0; i < n; i++) chunks.push({ g: `${g} (${i + 1}/${n})`, key: `${g}-${i + 1}`, pages: all.slice(i * 3, i * 3 + 3) });
  }
  const lastChunkOf = new Map<string, string>();
  for (const c of chunks) for (const p of c.pages) for (const s of p.requirements) lastChunkOf.set(s, c.key);
  for (const { g, key, pages } of chunks) {
    const beDeps = uniq(pages.flatMap((p) => p.apis).map((a) => bp.endpoints.find((e) => e.id === a)?.module).filter((x): x is string => !!x)).filter((mod) => publicModules.some((m) => m.id === mod)).map((mod) => `be:${mod}`);
    const scopes = uniq(pages.flatMap((p) => p.requirements));
    const mine = scopes.filter((s) => lastChunkOf.get(s) === key && e2eScopes.has(s));
    integration.push({ g, scopes: mine, beDeps });
    // Làn frontend chỉ code theo hợp đồng docs/API.md – không cần backend chạy; e2e chạy ở task Tích hợp
    tasks.push({
      key: `fe:${key}`, phase: 'Frontend', lane: 'frontend', title: `Nhóm trang ${g}: ${pages.map((p) => p.route).join(', ')}`,
      deps: ['fe:shell'], scopes,
      read: pages.map((p) => `docs/FRONTEND.md#${pageAnchor(p)}`),
      skill: 'frontend-page',
      done: [
        ...pages.map((p) => `\`${p.route}\` – ${p.name}: đủ testid, thông báo nguyên văn, 4 trạng thái`),
        `Gọi API đúng hợp đồng: ${uniq(pages.flatMap((p) => p.apis)).map((a) => `\`${a}\``).join(', ')}`,
      ],
      verify: pack.taskCommands.feShell,
    });
    feKeys.push(`fe:${key}`);
  }
  const lastFe = tasks[tasks.length - 1]!;
  lastFe.milestone = 'frontend';

  /* ---------------- Tích hợp: ghép FE + BE, chạy e2e theo nhóm trang */
  tasks.push({
    key: 'integrate', phase: 'Tích hợp', lane: 'main', title: 'Ghép frontend + backend, chạy e2e', deps: uniq([...ordered.map((m) => `be:${m.id}`), ...feKeys]),
    scopes: uniq(integration.flatMap((x) => x.scopes)),
    read: ['docs/TESTING.md', 'rules/testing.md'], skill: 'run-acceptance',
    done: hasTests
      ? [
        ...integration.filter((x) => x.scopes.length).map((x) => `Nhóm \`${x.g}\`: \`npx playwright test acceptance/e2e --grep "${grepTag(x.scopes)}"\` pass`),
        'Test fail → sửa code FE/BE (không sửa test); lỗi do lệch hợp đồng → sửa phía sai so với docs/API.md',
      ]
      : [
        '`npm run dev:all` chạy được; mọi trang trong FRONTEND.md mở được và gọi đúng API (không lỗi console, không 404/500)',
        'Lỗi do lệch hợp đồng → sửa phía sai so với docs/API.md',
      ],
    verify: hasTests ? `${pack.taskCommands.feShell} && npx playwright test acceptance/e2e` : `${pack.taskCommands.feShell} && npm run build`,
  });

  /* ---------------- Hoàn thiện */
  tasks.push({
    key: 'final', phase: 'Hoàn thiện', lane: 'main', title: 'Nghiệm thu cuối', deps: tasks.map((t) => t.key), scopes: [...allScopes, 'SEC'],
    read: ['PROMPT.md', 'DECISIONS.md'], skill: 'run-acceptance',
    done: ['Definition of Done trong `PROMPT.md` đạt hết', 'Xử lý xong mọi `BLOCKED`', 'README chạy đúng từ đầu trên DB trống'],
    verify: `npm run lint && npm run typecheck && npm run build && npm run test${hasTests ? ' && npm run acceptance' : ''}`,
  });

  // đánh số theo thứ tự (đã là thứ tự topo)
  const idOf = new Map(tasks.map((t, i) => [t.key, `T${String(i + 1).padStart(2, '0')}`]));
  return tasks.map((t) => ({ ...t, id: idOf.get(t.key)!, deps: t.key === 'final' ? [] : t.deps.map((d) => idOf.get(d)!).filter(Boolean) }));
}

function topoModules(mods: Module[], all: Module[]): Module[] {
  const ids = new Set(mods.map((m) => m.id));
  const out: Module[] = [];
  const seen = new Set<string>();
  const visit = (m: Module, stack: string[]) => {
    if (seen.has(m.id)) return;
    if (stack.includes(m.id)) throw new Error(`Phụ thuộc vòng giữa module: ${[...stack, m.id].join(' → ')}`);
    for (const d of m.dependsOn) {
      const dep = all.find((x) => x.id === d);
      if (dep && ids.has(dep.id)) visit(dep, [...stack, m.id]);
    }
    seen.add(m.id);
    out.push(m);
  };
  for (const m of mods) visit(m, []);
  return out;
}
