import { describe, expect, it } from 'vitest';
import { pinOf } from '../../assemble/modules';
import { stableJson } from '../../util';
import { blueprintOf, designInputs, designTask } from '../agents/build';
import { crFixture } from './cr-fixture';
import { CHANGE_PROMPTS } from './intake';
import { patchDesignRun } from './patch-design';

describe('Vá thiết kế module theo yêu cầu bổ sung (cr-design)', async () => {
  const { inputs, inputs2, prev, prevBp, spec, ep, page, changed, ctxWith, packVersion } = await crFixture();
  const pack = { version: packVersion };

  it('thêm bảng, endpoint, trang mới; endpoint và trang cũ giữ nguyên từng byte; mang ghim bố cục bản trước', async () => {
    const { ctx, seen } = ctxWith(inputs2, { [CHANGE_PROMPTS.design]: { endpoints: [ep], pages: [page] } });
    const out = await patchDesignRun({ prev, prevSpec: spec, prevBp, input: changed })(ctx);
    expect(seen.map((s) => s.promptVersion)).toEqual([CHANGE_PROMPTS.design]);
    expect(seen[0]!.user).toContain('Gửi bình luận sản phẩm');
    expect(out.data.entities.map((e) => e.name)).toContain('Comment');
    expect(out.iface.endpoints.slice(0, prev.iface.endpoints.length).map((e) => stableJson(e))).toEqual(prev.iface.endpoints.map((e) => stableJson(e)));
    expect(out.iface.endpoints.at(-1)!.id).toBe('comments.list');
    expect(out.iface.pages.at(-1)!.route).toBe('/binh-luan');
    expect(out.layoutPin).toEqual(pinOf(prevBp));
    expect(blueprintOf(changed, designInputs(inputs2), out, pack.version).layoutPin).toEqual(pinOf(prevBp));
  });

  it('cổng G2 của việc Thiết kế đạt trên bản vá', async () => {
    const { ctx } = ctxWith(inputs2, { [CHANGE_PROMPTS.design]: { endpoints: [ep], pages: [page] } });
    const out = await patchDesignRun({ prev, prevSpec: spec, prevBp, input: changed })(ctx);
    expect(designTask(changed).gate!(out, inputs2)).toEqual([]);
  });

  it('đặc tả không đổi (chỉ sửa giao diện): không gọi AI, API và trang giữ nguyên', async () => {
    const { ctx, seen } = ctxWith(inputs);
    const out = await patchDesignRun({ prev, prevSpec: spec, prevBp, input: changed })(ctx);
    expect(seen).toHaveLength(0);
    expect(stableJson(out.iface)).toBe(stableJson(prev.iface));
  });
});
