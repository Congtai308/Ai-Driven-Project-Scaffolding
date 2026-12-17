import { describe, expect, it } from 'vitest';
import type { AgentContext } from '../types';
import { acceptTask, fixFieldTypos } from './accept';
import { bannedIn, proposeTask, specTask, type TeamInput } from './analysis';
import { VAGUE_WORDS } from './vague';
import { sample } from './fixtures';

const input: TeamInput = {
  projectId: '00000000-0000-4000-8000-000000000001',
  topic: { name: 'Quán cà phê', description: 'Web đặt món cho quán cà phê nhỏ', source: { kind: 'knowledge', system: 'Bán hàng' }, uiStyle: 'am-cung', autoUi: true },
  docs: [],
  features: null,
  answers: null,
  runMode: 'auto',
};

describe('cổng chữ cấm của Validator ngay tại Agent viết ra', () => {
  it('bannedIn tìm đúng chữ Validator bộ khung cấm, kèm vị trí', () => {
    expect(bannedIn({ a: ['Món có tùy chọn size?', 'ổn'], b: 'TODO' })).toEqual(['a.0: "Món có tùy chọn size?"', 'b: "TODO"']);
    expect(bannedIn({ a: 'Lựa chọn thêm size' })).toEqual([]);
  });

  it('đề xuất có câu hỏi chứa "tùy chọn" thì trượt cổng để Spec viết lại', () => {
    const s = sample();
    const gate = proposeTask(input).gate!;
    expect(gate(s.proposal, {})).toEqual([]);
    s.proposal.questions[0]!.question = 'Món có tùy chọn size không?';
    expect(gate(s.proposal, {})[0]).toMatch(/questions\.0\.question.*tùy chọn/);
  });

  it('requirements có "nếu cần" thì trượt cổng', () => {
    const s = sample();
    const gate = specTask(input).gate!;
    expect(gate(s.spec, {})).toEqual([]);
    s.spec.requirements[1]!.constraints.push('Ghi chú nếu cần');
    expect(gate(s.spec, {})).toHaveLength(1);
  });
});

/** Gọi việc một lần với AI giả: trả `reply`, ghi lại system prompt và dữ liệu gửi đi. */
async function capture(task: { run: (ctx: AgentContext) => Promise<unknown> }, inputs: Record<string, unknown>, reply: unknown) {
  const seen: { system: string; data: Record<string, unknown> }[] = [];
  const ctx = {
    runId: 'r1', taskId: 't', attempt: 1, pass: 0, level: 'normal', inputs, feedback: [], progress: () => {}, usage: () => {}, openTicket: () => {},
    call: async (req: { system: string; user: string }) => {
      seen.push({ system: req.system, data: JSON.parse(req.user.match(/<du_lieu>([\s\S]*?)<\/du_lieu>/)![1]!) as Record<string, unknown> });
      return { text: JSON.stringify(reply), tokensIn: 1, tokensOut: 1, cacheHit: false };
    },
  } as unknown as AgentContext;
  const out = await task.run(ctx);
  return { out, seen };
}

describe('phòng lỗ hổng ngay khi viết (bớt vòng Phản biện, L-16)', () => {
  it('Spec: cấm đúng các từ G1 chấm mơ hồ, đòi lỗi "không tồn tại / sai trạng thái" và cách xử lý thao tác hàng loạt', async () => {
    const s = sample();
    const { seen } = await capture(specTask(input), { proposal: s.proposal, confirmed: s.confirmed }, s.spec);
    const sys = seen[0]!.system;
    for (const w of VAGUE_WORDS) expect(sys).toContain(`"${w}"`);
    expect(sys).toMatch(/không tồn tại/);
    expect(sys).toMatch(/trạng thái hiện tại không cho phép/);
    expect(sys).toMatch(/hàng loạt/);
    // Chính prompt không bảo Agent chọn "mặc định hợp lý" (từ G1 chấm mơ hồ).
    expect(sys).not.toContain('mặc định hợp lý');
  });

  it('Tiêu chí: nhận tên trường của entity và vòng đời trạng thái để không tự đặt tên trường', async () => {
    const s = sample();
    const { seen } = await capture(acceptTask(), { spec: s.spec, domain: s.domain }, s.acceptance);
    const d = seen[0]!.data as { truong: { entity: string; fields: string[] }[]; vongDoi: unknown[] };
    expect(d.truong[0]!.fields).toEqual(s.domain.entities[0]!.fields.map((f) => f.name));
    expect(d.vongDoi).toEqual(s.domain.states);
    expect(seen[0]!.system).toMatch(/chép đúng tên trường/);
  });

  it('Tiêu chí: tên trường gõ có dấu (thoi_diem_xuất_ban) tự sửa về đúng tên đã dùng ở requirement, không gọi AI lại', () => {
    const s = sample();
    s.spec.requirements[0]!.constraints.push('Lưu thoi_diem_xuat_ban khi xuất bản');
    s.acceptance.scenarios[0]!.then = 'Bài có thoi_diem_xuất_ban là giờ hiện tại';
    const fixed = fixFieldTypos(s.acceptance, s.spec, s.domain);
    expect(fixed.scenarios[0]!.then).toBe('Bài có thoi_diem_xuat_ban là giờ hiện tại');
    // Chữ có dấu không phải tên trường thì giữ nguyên.
    expect(fixed.scenarios[1]!.then).toBe(s.acceptance.scenarios[1]!.then);
  });

  it('Tiêu chí: tự sửa tên trường được áp vào kết quả của việc', async () => {
    const s = sample();
    s.spec.requirements[0]!.constraints.push('Lưu thoi_diem_xuat_ban khi xuất bản');
    const reply = structuredClone(s.acceptance);
    reply.scenarios[0]!.then = 'có thoi_diem_xuất_ban';
    const { out } = await capture(acceptTask(), { spec: s.spec, domain: s.domain }, reply);
    expect((out as typeof reply).scenarios[0]!.then).toBe('có thoi_diem_xuat_ban');
  });
});
