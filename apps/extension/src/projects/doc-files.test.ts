import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ProjectView } from '@aipco/contracts';
import { afterAll, describe, expect, it } from 'vitest';
import { renderHandover } from '../webview/result-view.js';
import { docsState } from './doc-files.js';

const root = mkdtempSync(join(tmpdir(), 'docs-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));
const put = (rel: string, text: string, at: string) => {
  const file = join(root, rel);
  mkdirSync(join(file, '..'), { recursive: true });
  writeFileSync(file, text);
  utimesSync(file, new Date(at), new Date(at));
};

describe('tài liệu bàn giao đã tạo thì mở, không làm lại (S2-156)', () => {
  it('chưa có file thì không ghi gì; có rồi thì biết còn đúng hay đã cũ', async () => {
    const khung = join(root, 'web');
    expect(await docsState(khung, join(root, '.aipso'))).toEqual({});
    put('web/docs/HUONG-DAN-SU-DUNG.html', '<div class="screen">', '2027-01-02T10:00:00Z');
    put('web/docs/HUONG-DAN-DEPLOY.html', '<main>bản kiểu cũ</main>', '2027-01-02T10:00:00Z');
    put('web/docs/BAO-CAO-KIEM-THU.html', '<div class="screen">', '2027-01-02T10:00:00Z');
    put('.aipso/modules/a/module.json', '{}', '2027-01-02T09:00:00Z');
    expect(await docsState(khung, join(root, '.aipso'))).toEqual({ guide: { stale: false }, deploy: { stale: true }, report: { stale: false } });
    // Kiểm thử lại sau khi lập báo cáo thì báo cáo cũ; build lại thì hướng dẫn cũ.
    expect((await docsState(khung, join(root, '.aipso'), '2027-01-02T11:00:00Z')).report).toEqual({ stale: true });
    put('.aipso/modules/a/module.json', '{}', '2027-01-02T12:00:00Z');
    expect((await docsState(khung, join(root, '.aipso'))).guide).toEqual({ stale: true });
  });

  it('nút: chưa có thì Tạo và mở; có rồi thì Mở, kèm Tạo lại; cũ thì nhắc', () => {
    const h = renderHandover({ docs: { guide: { stale: false }, deploy: { stale: true } } } as unknown as ProjectView);
    const [guide, deploy, report] = h.split('class="hv-item"').slice(1) as [string, string, string];
    expect(guide).toContain('data-action="handover.open" data-kind="guide"');
    expect(guide).toContain('Tạo lại');
    expect(guide).not.toContain('Bản này đã cũ');
    expect(deploy).toContain('Bản này đã cũ');
    expect(report).toContain('Tạo và mở');
    expect(report).not.toContain('handover.open');
  });
});
