import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * PROMPT-DAY-DU.md (S2-128): một file đủ để một AI khác dựng lại dự án, ghép bằng code từ chính tài liệu, schema, seed,
 * phiên bản thư viện và giao diện đã duyệt của khung (không gọi AI, không tốn token, tất định). PROMPT.md giữ ngắn cho
 * Build Agent.
 */
export const FULL_PROMPT_PATH = 'PROMPT-DAY-DU.md';

const PARTS: [string, string[]][] = [
  ['Quy tắc và quy trình', ['CLAUDE.md', 'PROCESS.md', 'rules/general.md', 'rules/security.md', 'rules/testing.md', 'rules/frontend.md', 'rules/backend.md', 'rules/database.md']],
  ['Yêu cầu', ['docs/REQUIREMENTS.md']],
  ['Kiến trúc và stack', ['docs/ARCHITECTURE.md', 'docs/STRUCTURE.md', 'docs/STACK.md', 'backend/package.json', 'frontend/package.json', 'docker-compose.yml', '.env.example', 'backend/.env.example']],
  ['Dữ liệu', ['docs/DATABASE.md', 'backend/prisma/schema.prisma', 'backend/prisma/seed-data.ts']],
  ['API và giao diện', ['docs/API.md', 'docs/FRONTEND.md', 'docs/DESIGN.md', 'frontend/src/styles/index.css']],
  ['Công việc và nghiệm thu', ['docs/TASKS.md', 'docs/TESTING.md']],
  ['Quyết định đã chốt khi làm', ['DECISIONS.md']],
];

const read = (khung: string, rel: string): string | null => {
  try {
    return readFileSync(join(khung, rel), 'utf8').replace(/\r\n?/g, '\n').trim();
  } catch {
    return null;
  }
};

/** Mockup: bỏ ảnh nhúng (dài, vô ích với AI đọc chữ) và script chuyển trang của AIPSO. */
const slim = (html: string) => html.replace(/data:[\w/+.-]+;base64,[A-Za-z0-9+/=]+/g, 'data:,').replace(/<script[^>]*proto\.js[^>]*><\/script>/g, '');

const block = (path: string, text: string) => `<tai-lieu duong-dan="${path}">\n${text}\n</tai-lieu>`;

export function renderFullPrompt(khung: string): string | null {
  const prompt = read(khung, 'PROMPT.md');
  if (prompt === null) return null;
  const name = /^# .*?Xây dựng hoàn chỉnh (.+)$/m.exec(prompt)?.[1] ?? 'dự án';
  const mockDir = join(khung, 'docs', 'mockups');
  const mockups = existsSync(mockDir) ? readdirSync(mockDir).filter((f) => /\.(html|css)$/.test(f)).sort().map((f) => `docs/mockups/${f}`) : [];
  const sections = [...PARTS, ['Giao diện đã duyệt (trang mẫu, làm giống)', mockups] as [string, string[]]].flatMap(([title, paths]) => {
    const found = paths.flatMap((p) => {
      let text = read(khung, p);
      if (text === null) return [];
      if (p === 'docs/TASKS.md') text = text.replaceAll('- [x]', '- [ ]');
      if (p.startsWith('docs/mockups/')) text = slim(text);
      return [block(p, text)];
    });
    return found.length ? [`## ${title}\n\n${found.join('\n\n')}`] : [];
  });
  return `${[
    `# Dựng lại dự án: ${name}`,
    [
      'Bạn là Coding Agent, làm việc trong một thư mục TRỐNG. Hãy dựng hoàn chỉnh dự án mô tả dưới đây, không hỏi lại, không dừng giữa chừng.',
      '',
      '- File này là nguồn duy nhất. Khi một tài liệu nhắc file khác (`docs/…`, `rules/…`, schema), đó là khối `<tai-lieu duong-dan="…">` cùng tên bên dưới; không có khối đó thì tự viết theo mô tả.',
      '- Tự tạo khung dự án đúng cấu trúc và đúng phiên bản thư viện trong `package.json`; chép nguyên `schema.prisma` và dữ liệu mẫu.',
      '- Lệnh `npm run doctor`, thư mục `acceptance/` và `scripts/` không có sẵn: tự viết lệnh cài, chạy, và test theo phần nghiệm thu.',
      '- Làm lần lượt theo các task T01 trở đi; xong mỗi task thì chạy lint, typecheck, build, test cho đạt rồi mới sang task sau.',
      '- Xong khi web chạy được, mọi trang giống trang mẫu, mọi yêu cầu làm đúng, có `docs/HDSD.md`.',
    ].join('\n'),
    ...sections,
  ].join('\n\n')}\n`;
}
