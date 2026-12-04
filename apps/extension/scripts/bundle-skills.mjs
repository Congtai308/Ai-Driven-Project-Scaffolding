// Đóng gói skill thiết kế vào apps/extension/skills theo DANH SÁCH CHO PHÉP (SRS mục 2.6, FR-70, NFR-16).
// Chạy trên máy nhóm có các skill gốc: node scripts/bundle-skills.mjs --taste <dir> --frontend-design <dir> --uupm <dir> --web-quality <dir>
// Không đóng gói script gọi mạng (taste/scripts/assets.mjs) và script Python của ui-ux-pro-max.
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'skills');

const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  if (i < 0 || !process.argv[i + 1]) throw new Error(`Thiếu --${name} <thư mục skill gốc>`);
  return process.argv[i + 1];
};

/** Mỗi skill: thư mục nguồn, các mẫu file được phép (đường dẫn tương đối, '*' chỉ một cấp; 'nguồn=>đích' để đổi chỗ khi chép, đích kết thúc '/' thì giữ tên file), giấy phép. */
const SKILLS = [
  {
    id: 'taste',
    name: 'design-taste-frontend (tasteskill v2)',
    src: arg('taste'),
    author: 'Leonxlnx',
    license: 'MIT',
    licenseFile: 'LICENSE',
    allow: ['SKILL.md', 'LICENSE', 'references/*.md', 'library/*.json', 'assets/base.css', 'assets/app.css', 'assets/base.js', 'assets/charts.js', 'scripts/draw.mjs', 'scripts/inspect.mjs', 'scripts/lint.mjs', 'scripts/lib/*.mjs'],
  },
  {
    id: 'frontend-design',
    name: 'frontend-design (Anthropic)',
    src: arg('frontend-design'),
    author: 'Anthropic',
    license: 'Apache-2.0',
    licenseFile: 'LICENSE.txt',
    allow: ['SKILL.md', 'LICENSE.txt'],
  },
  {
    id: 'ui-ux-pro-max',
    name: 'ui-ux-pro-max',
    src: arg('uupm'),
    author: 'Next Level Builder',
    license: 'MIT',
    licenseFile: 'LICENSE',
    allow: ['LICENSE', 'src/ui-ux-pro-max/data/*.csv=>data/', 'src/ui-ux-pro-max/data/catalog-summary.json=>data/catalog-summary.json', 'src/ui-ux-pro-max/scripts/tests/fixtures/relevance-cases.json=>fixtures/relevance-cases.json', 'src/ui-ux-pro-max/scripts/tests/fixtures/relevance-baseline.json=>fixtures/relevance-baseline.json'],
  },
  {
    id: 'web-quality',
    name: 'web-quality-skills (accessibility)',
    src: arg('web-quality'),
    author: 'Addy Osmani',
    license: 'MIT',
    licenseFile: 'LICENSE',
    allow: ['LICENSE', 'skills/accessibility/SKILL.md=>accessibility/SKILL.md'],
  },
];

const toLf = (text) => text.replace(/\r\n/g, '\n');

const match = (pattern, rel) => {
  const re = new RegExp('^' + pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]+') + '$');
  return re.test(rel);
};

function walk(dir, base = dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p, base) : [relative(base, p).split('\\').join('/')];
  });
}

rmSync(OUT, { recursive: true, force: true });
const files = [];
for (const s of SKILLS) {
  if (!existsSync(s.src)) throw new Error(`Không thấy skill ${s.id} ở ${s.src}`);
  const rules = s.allow.map((a) => { const [from, to] = a.split('=>'); return { from, to }; });
  const picked = walk(s.src).filter((rel) => rules.some((r) => match(r.from, rel))).sort();
  for (const r of rules) if (!r.from.includes('*') && !picked.includes(r.from)) throw new Error(`Skill ${s.id} thiếu file ${r.from}`);
  for (const rel of picked) {
    const to0 = rules.find((r) => match(r.from, rel))?.to;
    const dest = !to0 ? rel : to0.endsWith('/') ? to0 + rel.split('/').pop() : to0;
    const to = join(OUT, s.id, dest);
    mkdirSync(dirname(to), { recursive: true });
    // File chữ chuẩn LF (R-GEN; git lưu LF nên mã băm phải tính trên LF), file nhị phân chép nguyên.
    if (/\.(md|txt|json|csv|mjs|js|css|html)$|LICENSE/.test(rel)) writeFileSync(to, toLf(readFileSync(join(s.src, rel), 'utf8')));
    else copyFileSync(join(s.src, rel), to);
    files.push({ path: `${s.id}/${dest}`, skill: s.id, sha256: createHash('sha256').update(readFileSync(to)).digest('hex') });
  }
}

const skills = SKILLS.map(({ id, name, author, license }) => ({ id, name, author, license }));
writeFileSync(join(OUT, 'manifest.json'), JSON.stringify({ note: 'Sinh bằng scripts/bundle-skills.mjs; không sửa tay.', skills, files }, null, 2) + '\n');

const notices = [
  '# THIRD_PARTY_NOTICES',
  '',
  'Extension AIPSO đóng gói nguyên văn các skill thiết kế dưới đây trong thư mục `skills/` (danh sách file và mã băm: `skills/manifest.json`).',
  'AIPSO không sửa nội dung các file này; phần nhóm viết thêm (quy tắc AIPSO, phần tra cứu ui-ux-pro-max chuyển sang TypeScript trong `packages/design-kb`) nằm ngoài thư mục `skills/`.',
  'Không đóng gói `scripts/assets.mjs` của design-taste-frontend (gọi mạng) và các script Python, logo, ảnh nền của ui-ux-pro-max.',
  '',
  ...SKILLS.flatMap((s) => [`## ${s.name}`, '', `Tác giả: ${s.author}. Giấy phép: ${s.license}.`, '', '```', readFileSync(join(s.src, s.licenseFile), 'utf8').trim(), '```', '']),
].join('\n');
writeFileSync(join(ROOT, 'THIRD_PARTY_NOTICES.md'), toLf(notices));
console.log(`Đã đóng gói ${files.length} file của ${SKILLS.length} skill vào ${relative(process.cwd(), OUT) || OUT}`);
