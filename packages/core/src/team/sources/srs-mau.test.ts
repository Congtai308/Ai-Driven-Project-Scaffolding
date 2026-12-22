import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { findWords, multiAction } from '../../quality-words';
import { EXTRACT_CHUNK_CHARS } from '../agents/extract';
import { enumValue } from '../agents/data';
import { mapNfr } from '../agents/nfr';
import { chunkSources, skippedSections, toSource } from './index';

const file = fileURLToPath(new URL('../../../../../examples/srs/SRS-PHIM-SO.md', import.meta.url));
const md = readFileSync(file, 'utf8');
const lines = md.split('\n');
const rows = (from: string, to: string) => {
  const a = lines.findIndex((l) => l.startsWith(from));
  const b = lines.findIndex((l, i) => i > a && l.startsWith(to));
  return lines.slice(a, b < 0 ? undefined : b).filter((l) => /^\|/.test(l) && !/^\|[-| ]+\|$/.test(l)).slice(1).map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));
};
const features = rows('## 3.', '## 4.');
const entities = [...md.matchAll(/^### Bảng .*\((ENT-[A-Z_]+)\)/gm)].map((m) => m[1]!);
const roles = new Set(['ROLE-GUEST', 'ROLE-CUSTOMER', 'ROLE-ADMIN']);

describe('SRS mẫu Phím Số khớp luật của đội Agent (S2-97)', () => {
  it('mọi FR liên tục, có đúng một mục đặc tả cùng tên, có trang hoặc được gọi từ FR khác', () => {
    expect(features.map((f) => f[0])).toEqual(features.map((_, i) => `FR-${String(i + 1).padStart(2, '0')}`));
    const heads = [...md.matchAll(/^### (FR-\d+) – (.+)$/gm)].map((m) => `${m[1]} ${m[2]}`);
    expect(heads).toEqual(features.map((f) => `${f[0]} ${f[1]}`));
    const known = new Set(features.map((f) => f[0]));
    expect([...md.matchAll(/(?<!N)FR-\d+/g)].filter((m) => !known.has(m[0]))).toEqual([]);
  });

  it('không có từ mơ hồ hay chữ bị cấm, tên chức năng chỉ một hành vi', () => {
    // "chuỗi trắng" của kỹ thuật ("khoảng trắng") không phải từ mơ hồ.
    const bad = lines.flatMap((l, i) => findWords(l.replace(/khoảng trắng/g, ''), 'vague').map((w) => `${i + 1}: ${w}`));
    expect(bad).toEqual([]);
    expect(features.filter((f) => multiAction(f[1]!))).toEqual([]);
  });

  it('mọi ROLE-, ENT-, BR- được nhắc đều có khai báo; bảng tham chiếu đúng bảng', () => {
    expect([...md.matchAll(/ROLE-[A-Z]+/g)].map((m) => m[0]).filter((r) => !roles.has(r))).toEqual([]);
    expect([...md.matchAll(/ENT-[A-Z_]+/g)].map((m) => m[0]).filter((e) => !entities.includes(e))).toEqual([]);
    const br = new Set(rows('## 8.', '## 9.').map((r) => r[0]));
    expect([...md.matchAll(/BR-\d+/g)].map((m) => m[0]).filter((b) => !br.has(b))).toEqual([]);
  });

  it('giá trị danh sách không trùng sau khi khung đổi sang mã enum; trạng thái trong vòng đời có trong bảng', () => {
    const lists = [...md.matchAll(/Giá trị: ([^;|]+)/g)].map((m) => m[1]!.split(',').map((x) => x.trim()));
    expect(lists.length).toBeGreaterThan(10);
    for (const l of lists) expect(new Set(l.map(enumValue)).size).toBe(l.length);
    const all = new Set(lists.flat());
    const states = rows('## 7.', '## 8.').filter((r) => r[0] !== 'Từ').flatMap((r) => [r[0]!, r[1]!]);
    expect(states.filter((s) => !all.has(s))).toEqual([]);
  });

  it('dữ liệu mẫu cộng đúng số key; ví dụ tính tiền đúng', () => {
    const seed = lines.filter((l) => /^\| \d+ \|/.test(l) && /bảo hành|ngày/.test(l)).join('\n');
    expect([...seed.matchAll(/(\d+) key\)/g)].reduce((n, m) => n + Number(m[1]), 0)).toBe(46);
    const vnd = (s: string) => Number(s.replace(/[.đ]/g, ''));
    const calc = rows('Ví dụ tính tiền', '## 14.').filter((r) => /^\d/.test(r[3]!));
    expect(calc.length).toBe(4);
    for (const r of calc) expect(vnd(r[2]!) - vnd(r[3]!)).toBe(vnd(r[4]!));
  });

  it('NFR có số đo thành cấu hình của khung: giới hạn đăng nhập, phiên, phân trang, CORS, bcrypt', () => {
    const { config, trace } = mapNfr(rows('## 12.', '## 13.').map((r) => ({ id: r[0]!, category: 'security', statement: r[2]!, metric: r[3]! })) as never);
    expect(config).toMatchObject({ pageSize: 12, pageSizeMax: 50, jwtAccessTtl: '30m', jwtRefreshTtl: '7d', bcryptRounds: 10 });
    expect(config.rateLimits).toMatchObject([{ path: '/auth/login', max: 10, windowSec: 60, nfr: 'NFR-05' }]);
    expect(trace.filter((t) => t.setting).map((t) => t.id)).toEqual(['NFR-04', 'NFR-05', 'NFR-06', 'NFR-07', 'NFR-08']);
  });

  it('đọc được bằng bộ đọc tài liệu; không mục nào bị bỏ; mỗi phần trong giới hạn', async () => {
    const s = await toSource('SRS-PHIM-SO.md', readFileSync(file));
    expect(s.problem).toBeUndefined();
    expect(skippedSections(s)).toEqual([]);
    const chunks = chunkSources([s], EXTRACT_CHUNK_CHARS);
    expect(Math.max(...chunks.map((c) => c.text.length))).toBeLessThanOrEqual(EXTRACT_CHUNK_CHARS);
    expect(chunks.length).toBeLessThan(12);
  });
});
