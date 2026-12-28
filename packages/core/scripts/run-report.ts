/**
 * Xem nhật ký đo của một dự án AIPSO (S2-97), không gọi AI:
 *   npm run run:report -- D:\duan\banhang            cả dự án + lần chạy mới nhất
 *   npm run run:report -- D:\duan\banhang --run <id>  một lần chạy
 *   thêm --strict: thoát mã 1 khi lần chạy đó (hoặc cả dự án) còn lỗi.
 */
import { existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { COST_EXTRA, COST_EXTRA_LABEL, freshTokens, type CostPart } from '@aipco/contracts';
import { projectCost, redoneByTask } from '../src/team/project-cost';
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
const cost = projectCost(aipso);
const redone = existsSync(join(aipso, 'runs')) ? redoneByTask(readdirSync(join(aipso, 'runs'), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort().map((id) => readRun(aipso, id))) : [];
const redoneText = redone.length ? [
  '# Trả lại lần hai (việc đã xong rồi làm lại)', '', '| Việc | Lời gọi | Token vào | Token ra |', '|---|---|---|---|',
  ...redone.map((r) => `| ${r.task} | ${r.calls} | ${r.tokensIn.toLocaleString('vi-VN')} | ${r.tokensOut.toLocaleString('vi-VN')} |`), '',
].join('\n') : '';
const row = (label: string, p: CostPart) => `| ${label} | ${p.calls} | ${p.tokensIn.toLocaleString('vi-VN')} | ${p.tokensOut.toLocaleString('vi-VN')} | ${freshTokens(p).toLocaleString('vi-VN')} | ${p.usd.toFixed(2)} |`;
const costText = cost.total.calls ? [
  '# Chi phí AI cả dự án', '',
  '| Phần | Lời gọi | Token vào | Token ra | Token chưa cache | USD theo giá API |', '|---|---|---|---|---|---|',
  row('Một lần chạy không lỗi', cost.clean),
  ...COST_EXTRA.filter((k) => cost.extra[k]?.calls).map((k) => row(`Tốn thêm: ${COST_EXTRA_LABEL[k].toLowerCase()}`, cost.extra[k]!)),
  row('Tổng thực tế', cost.total), '',
  ...(cost.unfinished.length ? [`Chưa xong (số chạy không lỗi còn thiếu): ${cost.unfinished.join(', ')}.`] : []),
  ...(cost.estimated ? ['Lời gọi trước bản L-50 không ghi chi phí nên tiền là ước tính (lệch 2 tới 5% so với số Claude Code báo).'] : []),
  ...(cost.quota ? [`Hạn mức gói tăng trong lúc chạy: tuần ${cost.quota.week} điểm %, 5 giờ ${cost.quota.fiveHour} điểm %.`] : []), '',
].join('\n') : '';
const last = wanted ? analyzeRun(readRun(aipso, wanted)) : project.runs.at(-1);
console.log([...(wanted ? [] : [costText, redoneText, renderProjectRunReport(project)]), ...(last ? [renderRunReport(last)] : [])].join('\n'));
const errors = [...(wanted ? [] : project.findings), ...(last?.findings ?? [])].some((f) => f.level === 'error');
if (args.includes('--strict') && errors) process.exit(1);
