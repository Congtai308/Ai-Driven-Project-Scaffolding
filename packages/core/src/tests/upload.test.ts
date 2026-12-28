import { AcceptanceTest, TestStep } from '@aipco/blueprint';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { crFixture } from '../team/change/cr-fixture';
import { testFilesFor } from '../team/agents/test';

describe('bộ chạy test tải được file (S2-113)', () => {
  it('bước gọi API kèm file và bước giao diện upload đi qua được tới spec và runtime', async () => {
    const bp = (await crFixture()).prevBp;
    const scope = bp.requirements[0]!.id;
    const base = { scope, polarity: 'happy', title: 'tải ảnh', when: 'w', then: 't' };
    const tests = [
      AcceptanceTest.parse({ ...base, id: `AT-${scope}-01`, level: 'api', steps: [{ do: 'request', as: 'admin', method: 'POST', path: '/admin/files', body: { name: 'a' }, files: { image: 'anh.png' }, expect: { status: 201 } }] }),
      AcceptanceTest.parse({ ...base, id: `AT-${scope}-02`, level: 'e2e', steps: [{ do: 'upload', testid: 'file-input', file: 'anh.png' }] }),
    ];
    const all = [...testFilesFor(bp, tests).values()].join('\n');
    expect(all).toContain('"files":{"image":"anh.png"}');
    expect(all).toContain('await ctx.upload("file-input", "anh.png");');
    expect(all).toContain('multipart');
    expect(all).toContain('setInputFiles');
    // File sinh ra phải đúng cú pháp (runtime nằm trong chuỗi nên tsc của repo không soi được).
    for (const [path, code] of testFilesFor(bp, tests)) if (path.endsWith('.ts')) expect(ts.transpileModule(code, { reportDiagnostics: true }).diagnostics, path).toEqual([]);
  });

  it('bước cũ không đổi', () => {
    expect(TestStep.parse({ do: 'click', testid: 'x' })).toEqual({ do: 'click', testid: 'x' });
  });
});
