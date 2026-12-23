/**
 * Xem nhật ký đo của một dự án AIPSO (S2-97), không gọi AI:
 *   npm run run:report -- D:\duan\banhang            cả dự án + lần chạy mới nhất
 *   npm run run:report -- D:\duan\banhang --run <id>  một lần chạy
 *   thêm --strict: thoát mã 1 khi lần chạy đó (hoặc cả dự án) còn lỗi.
 */
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { analyzeProject, analyzeRun, readRun, renderProjectRunReport, renderRunReport } from '../src/team/run-report';

const args = process.argv.slice(2);
const at = args.indexOf('--run');
const wanted = at >= 0 ? args[at + 1] : undefined;
const dir = args.find((a, i) => !a.startsWith('--') && (at < 0 || i !== at + 1));
const aipso = dir ? join(resolve(process.env.INIT_CWD ?? '.', dir), '.aipso') : '';
if (!dir || !existsSync(aipso) || (wanted !== undefined && !existsSync(join(aipso, 'runs', wanted, 'run.json')))) {
  console.error(!dir ? 'Cách dùng: npm run run:report -- <thư mục dự án> [--run <id>] [--strict]' : !existsSync(aipso) ? `Không có ${aipso}` : `Không có lần chạy ${wanted}`);
  process.exit(2);
}
const project = analyzeProject(aipso);
const last = wanted ? analyzeRun(readRun(aipso, wanted)) : project.runs.at(-1);
console.log([...(wanted ? [] : [renderProjectRunReport(project)]), ...(last ? [renderRunReport(last)] : [])].join('\n'));
const errors = [...(wanted ? [] : project.findings), ...(last?.findings ?? [])].some((f) => f.level === 'error');
if (args.includes('--strict') && errors) process.exit(1);
