import { DESIGN_PROMPTS } from '../design/by-module';
import { describe, expect, it } from 'vitest';
import { pinOf } from '../../assemble/modules';
import { stableJson } from '../../util';
import { blueprintOf, designInputs, designTask } from '../agents/build';
import { crFixture } from './cr-fixture';
import { patchDesignRun } from './patch-design';

describe('Vá thiết kế module theo yêu cầu bổ sung (cr-design)', async () => {
  const { inputs, inputs2, prev, prevBp, spec, ep, page, changed, ctxWith, packVersion } = await crFixture();
  const pack = { version: packVersion };

  it('thêm bảng, endpoint, trang mới; endpoint và trang cũ giữ nguyên từng byte; mang ghim bố cục bản trước', async () => {
    const { ctx, seen } = ctxWith(inputs2, { [DESIGN_PROMPTS.api]: { endpoints: [ep] }, [DESIGN_PROMPTS.ui]: { pages: [page] } });
    const out = await patchDesignRun({ prev, prevSpec: spec, prevDomain: inputs.domain, prevBp, input: changed })(ctx);
    // Chỉ module mới (comments) được thiết kế: một lượt API, một lượt trang; module khác giữ nguyên, không có lượt nền.
    expect(seen.map((s) => s.promptVersion)).toEqual([DESIGN_PROMPTS.api, DESIGN_PROMPTS.ui]);
    expect(seen[0]!.user).toContain('"module":{"id":"comments"');
    expect(seen[0]!.user).toContain('Gửi bình luận sản phẩm');
    expect(out.data.entities.map((e) => e.name)).toContain('Comment');
    const byId = new Map(out.iface.endpoints.map((e) => [e.id, stableJson(e)]));
    for (const e of prev.iface.endpoints) expect(byId.get(e.id)).toBe(stableJson(e));
    expect(out.iface.endpoints.at(-1)!.id).toBe('comments.list');
    expect(out.iface.pages.at(-1)!.route).toBe('/binh-luan');
    expect(out.layoutPin).toEqual(pinOf(prevBp));
    expect(blueprintOf(changed, designInputs(inputs2), out, pack.version).layoutPin).toEqual(pinOf(prevBp));
  });

  it('cổng G2 của việc Thiết kế đạt trên bản vá', async () => {
    const { ctx } = ctxWith(inputs2, { [DESIGN_PROMPTS.api]: { endpoints: [ep] }, [DESIGN_PROMPTS.ui]: { pages: [page] } });
    const out = await patchDesignRun({ prev, prevSpec: spec, prevDomain: inputs.domain, prevBp, input: changed })(ctx);
    expect(designTask(changed).gate!(out, inputs2)).toEqual([]);
  });

  it('đặc tả không đổi (chỉ sửa giao diện): không gọi AI, API và trang giữ nguyên', async () => {
    const { ctx, seen } = ctxWith(inputs);
    const out = await patchDesignRun({ prev, prevSpec: spec, prevDomain: inputs.domain, prevBp, input: changed })(ctx);
    expect(seen).toHaveLength(0);
    expect(stableJson(out.iface)).toBe(stableJson(prev.iface));
  });

  it('yêu cầu bổ sung đổi quy tắc: so được với bản nghiệp vụ trước, kiểm phần giữ lại có dính tới', async () => {
    const rule = { code: 'BR-99', statement: 'Đánh giá chỉ sửa được trong 24 giờ', requirements: ['R13'] };
    const { ctx, seen } = ctxWith({ ...inputs, domain: { ...inputs.domain, rules: [...inputs.domain.rules, rule] } }, { [DESIGN_PROMPTS.impact]: { canSua: [] } });
    await patchDesignRun({ prev, prevSpec: spec, prevDomain: inputs.domain, prevBp, input: changed })(ctx);
    expect(seen.map((s) => s.promptVersion)).toEqual([DESIGN_PROMPTS.impact]);
    expect(seen[0]!.user).toContain('BR-99');
  });
});
