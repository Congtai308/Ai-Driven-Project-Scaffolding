import type { GithubView, ProjectSummary } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import { gitGraph, renderGithub, renderGithubHome, scanKey } from './github-view.js';

const now = new Date('2026-12-05T08:10:00.000Z');
const base: GithubView = { project: { name: 'Quán Cà Phê', slug: 'quan-ca-phe', khungDir: 'D:\\cafe\\cafe' }, git: null, record: null, repoName: 'quan-ca-phe-aipso', options: { autoPush: false, pushModuleBranches: false, repoName: null, topics: [], branch: null }, checks: [], scan: null, busy: null, error: null, notice: null };
const git = { branch: 'main', branches: [{ name: 'main', commits: 3, merged: true, current: true }, { name: 'mod/menu', commits: 2, merged: true, current: false }], commits: [{ hash: '9f2e1ab', subject: 'chore: khung <project>', at: '2026-12-05T08:00:00.000Z' }], dirty: 0, remote: null };

describe('renderGithub (M5)', () => {
  it('chưa có khung: báo dùng sau bước Dựng khung; chưa chọn dự án: hướng dẫn', () => {
    expect(renderGithub({ ...base, project: { ...base.project!, khungDir: null } }, now)).toContain('Chưa có khung project');
    expect(renderGithub({ ...base, project: null }, now)).toContain('Chưa chọn dự án');
  });

  it('khung chưa có git: nút Khởi tạo git; tên repo sẽ tạo; Mở trên GitHub và chép clone tắt khi chưa đẩy', () => {
    const h = renderGithub(base, now);
    expect(h).toContain('data-gh="init"');
    expect(h).toContain('<code>D:\\cafe\\cafe</code>');
    expect(h).toContain('quan-ca-phe-aipso');
    expect(h).toMatch(/data-gh="open" disabled/);
    expect(h).toMatch(/data-gh="copyClone" disabled/);
    expect(h).toContain('data-gh="push"');
  });

  it('đã đẩy: owner/tên, "Đã đẩy 10 phút trước", nhánh và commit (escape), lệnh clone; cấu hình chưa có thì tắt kèm lý do', () => {
    const h = renderGithub({ ...base, git, record: { owner: 'nhom4', name: 'quan-ca-phe-aipso', url: 'https://github.com/nhom4/quan-ca-phe-aipso', pushedAt: '2026-12-05T08:00:00.000Z', commit: '9f2e1ab', branch: 'main' }, scan: { ok: true, findings: [] } }, now);
    expect(h).toContain('nhom4/quan-ca-phe-aipso');
    expect(h).toContain('đã đẩy 10 phút trước');
    expect(h).toContain('quét bí mật sạch');
    // Commit duy nhất đã đẩy rồi: nút đẩy ghi rõ không còn commit mới.
    expect(h).toContain('Đã đẩy hết, đẩy lại');
    expect(h).toContain('chore: khung &lt;project&gt;');
    expect(h).toContain('gh repo clone nhom4/quan-ca-phe-aipso');
    expect(h).toMatch(/Repo riêng tư[\s\S]*?Luôn bật/);
    expect(h).not.toContain('style=');
  });

  it('có bí mật: danh sách đã che hiện rõ; đang đẩy: nút tắt và dòng tiến độ', () => {
    const h = renderGithub({ ...base, git, scan: { ok: false, findings: ['.env File .env (chứa cấu hình thật)'] }, error: 'Không đẩy: tìm thấy 1 chỗ', busy: 'Đẩy lên GitHub' }, now);
    expect(h).toContain('Bí mật cần xử lý trước khi đẩy');
    expect(h).toContain('role="alert">Không đẩy');
    expect(h).toMatch(/data-gh="push" disabled/);
    expect(h).toContain('Đẩy lên GitHub…');
    expect(h).toContain('data-gh-scan="hide" aria-label="Tắt danh sách bí mật"');
  });

  it('tắt bảng bí mật: bảng ẩn, số phát hiện ở đầu thành nút xem lại', () => {
    const v = { ...base, git, scan: { ok: false, findings: ['.env File .env (chứa cấu hình thật)'] } };
    const h = renderGithub(v, now, [], true);
    expect(h).not.toContain('Bí mật cần xử lý trước khi đẩy');
    expect(h).toContain('data-gh-scan="show">quét bí mật: 1 phát hiện</button>');
    expect(scanKey(v)).toContain('|1|.env');
  });
});

describe('renderGithub: công tắc thật, kiểm theo nhánh, khung rõ', () => {
  it('công tắc tự đẩy và đẩy nhánh module bấm được, đúng trạng thái; commit sau mỗi task luôn bật', () => {
    const h = renderGithub({ ...base, git, options: { ...base.options, autoPush: true } }, now);
    expect(h).toMatch(/<button type="button" class="switch on" role="switch" aria-checked="true" data-gh-opt="autoPush"/);
    expect(h).toMatch(/<button type="button" class="switch" role="switch" aria-checked="false" data-gh-opt="pushModuleBranches"/);
    expect(h).toContain('Commit sau mỗi task');
    expect(h).not.toContain('title="Chưa có');
  });

  it('đồ thị ghi kết quả G4 thật của từng nhánh (kể cả nhánh đã ghép rồi xóa); commit có kiểm tra thì kèm chip G4; các khối có khung', () => {
    const checks = [
      { branch: 'mod/menu', part: 'menu', tasks: ['T04'], g4: true, rounds: 1, commit: '9f2e1ab' },
      { branch: 'mod/orders', part: 'orders', tasks: ['T05'], g4: false, rounds: 2, commit: 'def5678' },
    ];
    const h = renderGithub({ ...base, git, checks }, now);
    expect(h).toContain('mod/menu · G4 đạt · 1 lần làm lại');
    expect(h).toContain('mod/orders · G4 trượt · 2 lần làm lại');
    expect(h).toMatch(/<code class="h">9f2e1ab<\/code><span class="br5">mod\/menu<\/span>[\s\S]*?✓ G4 đạt/);
    expect(h.match(/<section class="box/g)!.length).toBeGreaterThanOrEqual(4);
  });
});

describe('renderGithub: khối Kho và Lần đẩy gần nhất (mockup v2)', () => {
  const record = { owner: 'nhom4', name: 'quan-ca-phe-aipso', url: 'https://github.com/nhom4/quan-ca-phe-aipso', pushedAt: '2026-12-05T08:00:00.000Z', commit: '9f2e1ab', branch: 'main' };
  it('chưa đẩy: đổi được tên repo, chọn nhánh chính trong các nhánh không phải mod/*, topics mặc định hiện sẵn; nút Lưu', () => {
    const h = renderGithub({ ...base, git }, now);
    expect(h).toMatch(/<input[^>]*name="repoName"[^>]*value="quan-ca-phe-aipso"(?![^>]*disabled)/);
    expect(h).toMatch(/<select[^>]*name="branch"[^>]*><option value="main" selected>main<\/option><\/select>/);
    expect(h).toContain('name="topics"');
    expect(h).toContain('aipso-generated');
    expect(h).toContain('data-gh="config"');
    expect(h).toContain('Đẩy lên GitHub lần đầu');
  });
  it('đã đẩy: tên repo khóa kèm lý do; topics đã lưu hiện thành chip (escape); khối Lần đẩy gần nhất có lúc, nhánh, commit, quét', () => {
    const h = renderGithub({ ...base, git, record, options: { ...base.options, topics: ['cafe', 'react'] }, scan: { ok: true, findings: [] } }, now);
    expect(h).toMatch(/name="repoName"[^>]*disabled/);
    expect(h).toContain('Đã tạo repo, đổi tên trên GitHub');
    expect(h).toContain('value="cafe, react"');
    expect(h).toContain('<span class="chip blue">cafe</span>');
    expect(h).toContain('<details class="kho4" open>');
  });
});

const done = { analyze: 'done', design: 'done', scaffold: 'done', build: 'pending' } as const;
const proj = (i: number, name: string, github: string | null, steps: ProjectSummary['steps'] = done, status: ProjectSummary['status'] = 'done'): ProjectSummary => ({
  id: `0000000${i}-0000-4000-8000-00000000000${i}`, name, dir: `D:/projects/p${i}`, status, steps, lastRun: null, next: null, updatedAt: '2026-12-05T07:10:00.000Z', hasBackup: true, detail: null,
  stats: { createdAt: '2026-12-01T00:00:00.000Z', runs: 1, tokens: 0, tasksDone: 0, tasksTotal: 0, g4Passed: 0, g4Total: 0, source: null, runMode: 'auto', github },
});

describe('renderGithubHome (M5 trang đầu)', () => {
  const list = [proj(1, 'Cửa hàng hoa', null), proj(2, 'Quán <Mộc>', 'nhom4/quan-moc-aipso'), proj(3, 'Thư viện', null, { ...done, scaffold: 'pending' }, 'paused')];

  it('đếm đã đẩy/chưa đẩy, repo đã đẩy lên đầu, tên được escape, nút mở M5 của đúng dự án', () => {
    const h = renderGithubHome(list, 'all', now);
    expect(h).toContain('Đã đẩy <b>1</b>');
    expect(h).toContain('Chưa đẩy <b>2</b>');
    expect(h.indexOf('nhom4/quan-moc-aipso')).toBeLessThan(h.indexOf('Cửa hàng hoa'));
    expect(h).toContain('Quán &lt;Mộc&gt;');
    expect(h).toContain('data-action="github" data-id="00000002-0000-4000-8000-000000000002"');
  });

  it('chưa dựng khung: nút đẩy tắt kèm lý do; lọc Đã đẩy chỉ còn repo đã đẩy', () => {
    expect(renderGithubHome(list, 'all', now)).toMatch(/disabled title="Chưa có khung project[^"]*">.*Chưa có khung/);
    const h = renderGithubHome(list, 'pushed', now);
    expect(h).toContain('Quán &lt;Mộc&gt;');
    expect(h).not.toContain('Cửa hàng hoa');
    expect(h).toContain('data-ghf="pushed" aria-pressed="true"');
  });

  it('chưa có dự án: mời tạo dự án mới; trang chi tiết có nút về Tất cả dự án', () => {
    expect(renderGithubHome([], 'all', now)).toContain('data-screen="M1"');
    expect(renderGithub(base, now)).toContain('data-gh-home');
  });
});

describe('M5 bản 4: đồ thị nhánh, trước khi đẩy', () => {
  const g2 = { ...git, branches: [...git.branches, { name: 'mod/orders', commits: 9, merged: false, current: false }] };
  const checks = [{ branch: 'mod/menu', part: 'menu', tasks: ['T07'], g4: true, rounds: 0, commit: 'a41c9e2' }, { branch: 'mod/reports', part: 'reports', tasks: ['T11'], g4: true, rounds: 1, commit: 'c71d0e4' }];
  it('đồ thị: đường main, mỗi nhánh module một làn; đã ghép thì nối về main; làm lại thì chấm rỗng; tối đa 6 chấm + "+n"', () => {
    const svg = gitGraph(g2, checks);
    expect(svg).toMatch(/^<svg class="ggraph"/);
    expect(svg).toContain('<title>main</title>');
    for (const b of ['mod/menu', 'mod/reports', 'mod/orders']) expect(svg).toContain(`>${b}`);
    expect(svg.match(/class="merge"/g)).toHaveLength(2);
    expect(svg).toContain('class="dot redo"');
    expect(svg).toContain('+3');
  });
  it('không có nhánh module: vẫn vẽ main với mỗi commit một chấm, ghi build lần lượt', () => {
    const svg = gitGraph({ ...git, branches: [git.branches[0]!] }, []);
    expect(svg).toMatch(/^<svg class="ggraph"/);
    expect(svg.match(/<circle /g)).toHaveLength(3);
    expect(svg).toContain('3 commit · build lần lượt');
    expect(svg).not.toContain('class="lane');
  });
  it('màn chi tiết có đồ thị và thẻ Trước khi đẩy (quét bí mật, G4, riêng tư, đăng nhập)', () => {
    const h = renderGithub({ ...base, git: g2, checks, scan: { ok: true, findings: [] } }, now);
    expect(h).toContain('class="ggraph"');
    expect(h).toMatch(/Trước khi đẩy[\s\S]*?Quét bí mật[\s\S]*?sạch[\s\S]*?G4[\s\S]*?2\/2[\s\S]*?Repo riêng tư[\s\S]*?Đăng nhập GitHub/);
  });
});

describe('M5 giống bản vẽ v4', () => {
  const list: ProjectSummary[] = [proj(1, 'Cửa hàng hoa', null), proj(2, 'Quán Cà Phê', 'nhom4/quan-ca-phe-aipso'), proj(3, 'Thư viện', null, { ...done, scaffold: 'pending' })];
  it('hàng nút tròn: dự án đang xem đứng đầu, đã dựng khung mới hiện, chưa đẩy ghi rõ; Tất cả dự án →', () => {
    const h = renderGithub({ ...base, git }, now, list);
    expect(h).toMatch(/<nav class="rsw"[^>]*><button type="button" class="rs on pushed" aria-current="true"[^>]*><svg class="fmark"[\s\S]*?<\/svg>quan-ca-phe<\/button>/);
    expect(h).toMatch(/data-action="github" data-id="00000001-0000-4000-8000-000000000001" title="Cửa hàng hoa · chưa đẩy"><svg class="fmark"[\s\S]*?<\/svg>Cửa hàng hoa · chưa đẩy/);
    expect(h.slice(0, h.indexOf('</nav>'))).not.toContain('<i class="dot');
    expect(h).not.toContain('Thư viện');
    expect(h).toContain('class="rs more" data-gh-home>Tất cả dự án →');
  });
  it('đếm commit mới so với lần đẩy: commit đã đẩy nằm sau 2 commit thì nút ghi Đẩy 2 commit mới', () => {
    const g3 = { ...git, commits: [{ hash: 'c3', subject: 'feat: c', at: '2026-12-05T08:05:00.000Z' }, { hash: 'c2', subject: 'feat: b', at: '2026-12-05T08:04:00.000Z' }, { hash: 'c1', subject: 'chore: khung', at: '2026-12-05T08:00:00.000Z' }] };
    const record = { owner: 'nhom4', name: 'quan-ca-phe-aipso', url: 'https://github.com/nhom4/quan-ca-phe-aipso', pushedAt: '2026-12-05T08:00:00.000Z', commit: 'c1', branch: 'main' };
    expect(renderGithub({ ...base, git: g3, record }, now)).toContain('Đẩy 2 commit mới');
  });
  it('Tự động: 3 công tắc, Commit sau mỗi task luôn bật (không bấm được), liên kết Cài đặt', () => {
    const h = renderGithub({ ...base, git }, now);
    expect(h).toMatch(/Tự động[\s\S]*?Đẩy khi build xong[\s\S]*?Commit sau mỗi task<\/span><span class="switch on locked" role="img"[\s\S]*?Đẩy cả nhánh module/);
    expect(h).toContain('data-screen="M12">Cài đặt › GitHub');
  });
});

describe('M5 giao diện R3: tháp phóng, 3 cách xem đồ thị', () => {
  const g2 = { ...git, commits: [{ hash: 'aaa1111', subject: 'feat(order): T04 Module order', at: '2026-12-05T07:00:00.000Z' }, { hash: 'bbb2222', subject: 'chore: khung project', at: '2026-12-01T07:00:00.000Z' }] };
  it('nút đổi cách xem Nhánh / Tuyến commit / Nhịp; Nhánh hiện sẵn, 2 cách còn lại ẩn', () => {
    const h = renderGithub({ ...base, git: g2 }, now);
    expect(h).toContain('data-ghview="branch" aria-pressed="true"');
    expect(h).toContain('<div data-gpanel="line" hidden>');
    expect(h).toContain('<div data-gpanel="heat" hidden>');
    expect(h).toContain('<div data-gpanel="branch">');
    expect(h).not.toContain('style=');
  });
  it('tuyến commit: cũ bên trái, mới bên phải, bỏ tiền tố loại commit; nhịp: đếm commit theo ngày', async () => {
    const { commitLine, commitHeat } = await import('./github-view.js');
    const line = commitLine(g2);
    expect(line.indexOf('bbb2222')).toBeLessThan(line.indexOf('aaa1111'));
    expect(line).toContain('>T04 Module order<');
    const heat = commitHeat(g2, now);
    const real = heat.slice(heat.indexOf('data-heat="real"'), heat.indexOf('data-heat="demo"'));
    expect(real.match(/<i class="h4"/g)).toHaveLength(2);
    // Mẫu demo: ẩn sẵn, ghi rõ không phải commit thật, đủ 20 tuần × 7 ngày, chữ AIPSO sáng.
    expect(heat).toContain('<button type="button" class="sm" data-heatdemo aria-pressed="false">');
    expect(heat).toContain('<div data-heat="demo" hidden>');
    expect(heat).toContain('không phải commit thật');
    const demo = heat.slice(heat.indexOf('data-heat="demo"'));
    expect(demo.match(/<i class="h/g)).toHaveLength(140);
    expect(demo.match(/<i class="h[34]"/g)!.length).toBeGreaterThan(40);
    expect(heat).toContain('2 commit trong 20 tuần gần nhất');
  });
  it('trước khi đẩy nằm trong tháp phóng có tên lửa, nút đẩy vẫn ở dưới', () => {
    const h = renderGithub({ ...base, git: g2 }, now);
    expect(h).toMatch(/<div class="tower"><svg class="px rk"[\s\S]*?<ul class="prepush">[\s\S]*?<\/ul><\/div><button type="button" class="cta wide" data-gh="push"/);
  });
});
