import type { Blueprint } from '@aipco/blueprint';
import type { ComposedPack } from '../packs';
import { table } from '../util';
import type { Task } from './tasks';

export function renderTasks(tasks: Task[]): string {
  const out: string[] = [
    '# TASKS.md – Checklist triển khai',
    '',
    '> Do Prompt Assembler ghép từ blueprint, sắp theo phụ thuộc. Làm theo `PROCESS.md`. Tick `[x]` khi đạt.',
    '> Mỗi task: **Làn · Phụ thuộc · Yêu cầu · Đọc · Skill · Đạt khi · Kiểm tra**.',
    '> Làn `backend` và `frontend` chạy **song song** bằng subagent (xem `PROMPT.md` mục 2); làn `main` do agent chính làm.',
  ];
  let phase = '';
  for (const t of tasks) {
    if (t.phase !== phase) {
      phase = t.phase;
      out.push('', `## ${phase}`);
    }
    const deps = t.key === 'final' ? 'tất cả task trước' : t.deps.length ? t.deps.join(', ') : '—';
    out.push(
      '',
      `- [ ] **${t.id} – ${t.title}**${t.milestone ? ` · **mốc ${t.milestone}**` : ''}`,
      `  - Làn: \`${t.lane}\` · Phụ thuộc: ${deps} · Yêu cầu: ${t.scopes.length ? t.scopes.join(', ') : '—'}`,
      `  - Đọc: ${t.read.map((r) => `\`${r}\``).join(', ')}`,
      ...(t.skill ? [`  - Skill: \`${t.skill}\``] : []),
      '  - Đạt khi:',
      ...t.done.map((d) => `    - ${d}`),
      `  - Kiểm tra: \`${t.verify}\``,
    );
  }
  return out.join('\n');
}

export function renderPrompt(bp: Blueprint, pack: ComposedPack, tasks: Task[]): string {
  const lane = (l: Task['lane']) => tasks.filter((t) => t.lane === l);
  const range = (ts: Task[]) => (ts.length > 1 ? `${ts[0]!.id}–${ts[ts.length - 1]!.id}` : ts[0]?.id ?? '—');
  const first = bp.requirements[0]!.id;
  const last = bp.requirements[bp.requirements.length - 1]!.id;
  return [
    `# Nhiệm vụ: Xây dựng hoàn chỉnh ${bp.project.name}`,
    '',
    'Bạn là Coding Agent. Hãy tự hoàn thành **toàn bộ** dự án theo tài liệu trong repo này, từ đầu đến cuối, **không hỏi lại và không dừng giữa chừng**.',
    '',
    '## 0. Trước khi bắt đầu',
    '```bash',
    'npm run doctor -- --fix',
    '```',
    'Doctor tự sửa phần làm được (tạo `.env`, `npm install`, cài Chromium cho Playwright, bật DB). Còn lỗi (Node sai bản, chưa có Docker…) → in đúng lệnh sửa; đây là việc duy nhất được phép dừng để báo người dùng chạy `scripts/setup.ps1` (Windows) hoặc `scripts/setup.sh`.',
    '',
    '## 1. Đọc một lần',
    '1. `CLAUDE.md` – quy tắc tổng, stack, bảng mặc định',
    '2. `PROCESS.md` – quy trình bắt buộc cho mỗi task',
    `3. \`docs/REQUIREMENTS.md\` – phạm vi ${first}–${last}`,
    `4. \`docs/TASKS.md\` – ${tasks.length} task (${tasks[0]!.id}–${tasks[tasks.length - 1]!.id})`,
    '',
    'Các file khác **chỉ đọc khi task yêu cầu** (mục "Đọc" của từng task, đọc đúng mục theo anchor).',
    '',
    '## 2. Thực hiện (song song 2 làn)',
    `1. **Làn main – tuần tự:** ${lane('main').filter((t) => t.phase === 'Nền tảng').map((t) => t.id).join(', ')}. Commit sau mỗi task.`,
    `2. **Chạy song song** – trong **cùng một lượt**, gọi 2 subagent bằng Task tool:`,
    `   - \`backend-dev\`: làm ${range(lane('backend'))} (làn \`backend\`)`,
    `   - \`frontend-dev\`: làm ${range(lane('frontend'))} (làn \`frontend\`)`,
    '   - Prompt cho mỗi subagent: "Làm các task làn <làn> chưa tick trong docs/TASKS.md theo .claude/agents/<tên>.md, báo cáo theo mẫu ở đó."',
    '   - Chờ cả 2 xong → tick các task đã đạt trong `docs/TASKS.md`, chép giả định subagent báo vào `DECISIONS.md`, commit theo làn (`git add backend` / `git add frontend`).',
    '   - Subagent báo `BLOCKED` hoặc còn task chưa đạt → gọi lại đúng subagent đó với danh sách task còn lại (tối đa 2 lần), sau đó tự làm.',
    `3. **Làn main – tuần tự:** ${lane('main').filter((t) => t.phase !== 'Nền tảng').map((t) => t.id).join(', ')} (ghép + e2e + nghiệm thu cuối).`,
    '- Không gọi được subagent → tự làm tuần tự theo thứ tự trong `docs/TASKS.md` (kết quả như nhau, chỉ chậm hơn).',
    '- Mỗi task tuân thủ đúng `PROCESS.md`. Bị ngắt hoặc phiên mới: đọc lại file này, tiếp tục từ task chưa tick đầu tiên.',
    '',
    '## 3. Quy tắc tự chủ',
    '- KHÔNG hỏi người dùng. KHÔNG xin xác nhận.',
    '- Cần quyết định → tra theo thứ tự: docs của task → `blueprint.json` → bảng mặc định trong `CLAUDE.md` → best practice phổ biến nhất của stack. Ghi 1 dòng vào `DECISIONS.md`.',
    '- Không có API key thật → dùng `.env.example` và service mock đã mô tả.',
    '- KHÔNG sửa, xóa, skip file trong `acceptance/` và `playwright.config.ts`. Test fail = code sai.',
    '- KHÔNG đổi stack, phiên bản, tên entity, endpoint, route, `data-testid` khác tài liệu.',
    '',
    '## 4. Hoàn thành khi (Definition of Done)',
    `- [ ] Mọi task trong \`docs/TASKS.md\` đã tick`,
    '- [ ] `npm run lint && npm run typecheck && npm run build` thành công',
    '- [ ] `npm run test` pass',
    ...(bp.tests.length ? [`- [ ] \`npm run acceptance\` pass 100% (${bp.tests.length} test)`] : ['- [ ] `npm run dev:all` chạy được, mọi trang mở được và gọi đúng API']),
    '- [ ] `DECISIONS.md` không còn mục ở trạng thái `BLOCKED`',
    '',
    `Khi xong, chạy \`npm run metrics:report\` (đo thời gian, token, task, nghiệm thu) rồi in bảng tóm tắt: số task, kết quả acceptance, số giả định đã ghi. (Stack: ${pack.combo} ${pack.id} – đã khóa.)`,
  ].join('\n');
}

export function renderTesting(bp: Blueprint, pack: ComposedPack, tasks: Task[]): string {
  const levelName = { api: 'A', e2e: 'E', security: 'S' } as const;
  const scopes = [...bp.requirements.map((r) => r.id), 'SEC'];
  const out: string[] = [
    '# TESTING.md – Đặc tả test nghiệm thu',
    '',
    bp.tests.length
      ? '> Sinh bởi Test Agent; code test trong `acceptance/` do Test Compiler sinh từ bảng này. **Coding Agent không sửa `acceptance/`.**'
      : '> **Test Agent đang tắt** ở phiên bản này – chưa có test nghiệm thu (L3–L5). Definition of Done dựa trên L1–L2 và chạy thử web. **Coding Agent không sửa `acceptance/`.**',
    '',
    '## 1. Cấp độ và lệnh',
    table(['Cấp', 'Nội dung', 'Lệnh', 'Người viết'], [
      ['L1', 'lint (gồm forbidden-patterns), typecheck, build', '`npm run lint && npm run typecheck && npm run build`', 'Stack Pack'],
      ['L2', 'Unit service', '`npm run test`', 'Coding Agent (theo `rules/testing.md`)'],
      ['L3', 'API contract', '`npx playwright test acceptance/api`', 'AIPSO'],
      ['L4', 'E2E UI', '`npx playwright test acceptance/e2e`', 'AIPSO'],
      ['L5', 'Bảo mật', '`npx playwright test acceptance/security`', 'AIPSO'],
      ['L3–L5', 'Toàn bộ nghiệm thu', '`npm run acceptance`', ''],
    ]),
    '',
    'Chạy theo yêu cầu: `npx playwright test --grep "@R05"` · theo loại: `--grep "@negative"`.',
    '',
    '**Cô lập dữ liệu**',
    '- `global-setup` kiểm checksum `.lock` rồi chạy `npm run db:reseed`.',
    '- Mỗi file test gọi `resetDb()` (= `db:reseed`) trong `beforeAll`; test trong file chạy tuần tự.',
    '- Test thay đổi giỏ/đơn dùng **khách mới** tự đăng ký (`at_<ngẫu nhiên>@test.com`), không dùng chung tài khoản seed.',
    `- Server được Playwright tự bật (\`npm run dev:be\`, \`npm run dev:fe\`) và chờ \`${pack.urls.api}/health\`.`,
    '',
    '## 2. Bảng test',
    'Loại: **A** = API (L3) · **E** = E2E (L4) · **S** = Security (L5). Dữ liệu theo seed trong `docs/DATABASE.md`.',
  ];
  for (const s of scopes) {
    const ts = bp.tests.filter((t) => t.scope === s);
    if (!ts.length) continue;
    const r = bp.requirements.find((x) => x.id === s);
    out.push('', `### ${s}${r ? ` – ${r.title}` : ' – Bảo mật chung'}`, table(['ID', 'Loại', 'Hướng', 'Khi', 'Kỳ vọng'], ts.map((t) => [t.id, levelName[t.level], t.polarity === 'happy' ? 'đúng' : 'lỗi', t.when, t.then])));
  }
  out.push('', '## 3. Ma trận truy vết', table(['Yêu cầu', 'Số test', 'Task'], scopes.map((s) => [
    s, bp.tests.filter((t) => t.scope === s).length, tasks.filter((t) => t.key !== 'final' && t.scopes.includes(s)).map((t) => t.id).join(', '),
  ])), '', `**Tổng: ${bp.tests.length} test**`);
  out.push(
    '',
    '## 4. Unit test tối thiểu',
    '- Mỗi service có ≥ 1 test cho luồng chính và ≥ 1 test cho **mỗi edge case** trong REQUIREMENTS.md thuộc module đó.',
    ...bp.modules.filter((m) => m.transactions.length).map((m) => `- \`${m.id}\`: ${m.transactions.join('; ')}.`),
  );
  return out.join('\n');
}
