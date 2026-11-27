// aipco-report giả: ghi .aipco/build-report.json như bản thật (tasks + acceptance)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const md = readFileSync('docs/TASKS.md', 'utf8');
const total = (md.match(/- \[[ x]\]/g) ?? []).length;
const done = (md.match(/- \[x\]/g) ?? []).length;
mkdirSync('.aipco', { recursive: true });
writeFileSync('.aipco/build-report.json', JSON.stringify({ tasks: { total, done, perTask: [] }, acceptance: { total: Number(process.env.FAKE_ACC_TOTAL ?? 5), passed: Number(process.env.FAKE_ACC_TOTAL ?? 5), failed: 0, flaky: 0, skipped: 0, durationMs: 1, failedIds: [] } }));
