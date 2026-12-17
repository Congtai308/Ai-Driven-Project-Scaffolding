import { Endpoint, Page, type Blueprint } from '@aipco/blueprint';
import type { SpecDoc } from '@aipco/contracts';
import { z } from 'zod';
import { pinOf } from '../../assemble/modules';
import { COMMON } from '../agents/analysis';
import { DesignBundle, designInputs } from '../agents/build';
import { actorsFrom, domainToData } from '../agents/data';
import { toAnalysis } from '../agents/convert';
import type { TeamInput } from '../agents/analysis';
import { askStructured } from '../llm-task';
import type { AgentContext } from '../types';
import { changedRequirements } from './affected';
import { CHANGE_PROMPTS } from './intake';

const DesignPatch = z.object({
  /** Endpoint thêm mới hoặc sửa (thay endpoint cùng id). */
  endpoints: z.array(Endpoint).default([]),
  /** Trang thêm mới hoặc sửa (thay trang cùng route). */
  pages: z.array(Page).default([]),
  removedEndpoints: z.array(z.string()).default([]),
  removedPages: z.array(z.string()).default([]),
});
type DesignPatch = z.infer<typeof DesignPatch>;

const SYSTEM = `${COMMON}

VAI TRÒ: Agent thiết kế module, lượt VÁ theo một yêu cầu bổ sung (web đã build xong, KHÔNG thiết kế lại).
NHIỆM VỤ: chỉ trả endpoint và trang THÊM MỚI hoặc SỬA để đáp ứng các requirement thêm/sửa.
- Endpoint: id "<module>.<action>", module là id module có trong danh sách; path bắt đầu "/" (không gồm /api); auth là public, auth hoặc id vai trò; errors liệt kê MỌI lỗi với status + message nguyên văn. Sửa thì giữ đúng id và trả đủ mọi trường.
- Trang: route, auth, group, layout, apis (id endpoint có sẵn hoặc vừa thêm), testids cho MỌI phần tử tương tác, messages nguyên văn, behaviors. Sửa thì giữ đúng route và trả đủ mọi trường; trang cũ chỉ sửa khi requirement cần.
- removedEndpoints, removedPages: chỉ khi requirement bị bỏ làm endpoint/trang thừa.
- Không trả endpoint hay trang không liên quan.`;

function upsert<T>(old: T[], add: T[], key: (x: T) => string, gone: Set<string>): T[] {
  const repl = new Map(add.map((x) => [key(x), x]));
  const kept = old.filter((x) => !gone.has(key(x))).map((x) => repl.get(key(x)) ?? x);
  const known = new Set(old.map(key));
  return [...kept, ...add.filter((x) => !known.has(key(x)))];
}

/**
 * Bản vá thiết kế: phần phân tích và dữ liệu tính lại bằng code từ đặc tả và mô hình nghiệp vụ mới (như luồng chính);
 * API và trang giữ bản trước, AI chỉ trả endpoint/trang thêm hoặc sửa cho requirement đổi. Kết quả mang ghim bố cục của
 * bản trước để mã task và vùng sở hữu của module cũ không đổi. Cổng G2 của việc Thiết kế vẫn chạy như luồng chính.
 */
export function patchDesignRun(o: { prev: DesignBundle; prevSpec: SpecDoc; prevBp: Blueprint; input: TeamInput }): (ctx: AgentContext) => Promise<DesignBundle> {
  return async (ctx) => {
    const i = designInputs(ctx.inputs);
    const analysis = toAnalysis(i.proposal, i.confirmed, i.spec, i.domain, i.acceptance, i.architecture);
    const { data } = domainToData(i.domain);
    // Giống luồng chính: entity User thêm cho đăng nhập thuộc module auth.
    const owner = analysis.modules.find((m) => m.id === 'auth') ?? analysis.modules[0]!;
    if (data.entities.some((e) => e.name === 'User') && !analysis.modules.some((m) => (m.entities ?? []).includes('User'))) owner.entities = ['User', ...(owner.entities ?? [])];
    const ch = changedRequirements(o.prevSpec, i.spec);
    const touched = new Set([...ch.added, ...ch.modified]);
    let patch: DesignPatch = { endpoints: [], pages: [], removedEndpoints: [], removedPages: [] };
    if (touched.size || ch.removed.length) {
      patch = await askStructured(ctx, {
        promptVersion: CHANGE_PROMPTS.design,
        system: SYSTEM,
        schema: DesignPatch,
        data: {
          yeuCauBoSung: (o.input.changes ?? []).map((c) => c.text),
          requirementThemSua: analysis.requirements.filter((r) => touched.has(r.id)),
          requirementBo: ch.removed,
          modules: analysis.modules.map((m) => ({ id: m.id, name: m.name, requirements: m.requirements })),
          vaiTro: analysis.roles,
          bang: data.entities.map((e) => ({ name: e.name, fields: e.fields.map((f) => f.name) })),
          endpointCo: o.prev.iface.endpoints.map((e) => ({ id: e.id, method: e.method, path: e.path, module: e.module, requirements: e.requirements })),
          trangCo: o.prev.iface.pages.map((p) => ({ route: p.route, name: p.name, group: p.group, apis: p.apis })),
          endpointLienQuan: o.prev.iface.endpoints.filter((e) => e.requirements.some((r) => touched.has(r))),
          trangLienQuan: o.prev.iface.pages.filter((p) => p.requirements.some((r) => touched.has(r))),
        },
        maxTokens: 32_000,
      });
    }
    const iface = {
      ...o.prev.iface,
      endpoints: upsert(o.prev.iface.endpoints, patch.endpoints, (e) => e.id, new Set(patch.removedEndpoints)),
      pages: upsert(o.prev.iface.pages, patch.pages, (p) => p.route, new Set(patch.removedPages)),
    };
    iface.auth = { ...iface.auth, actors: actorsFrom(data.seed.accounts, i.domain.roles) };
    return DesignBundle.parse({ analysis, data, iface, layoutPin: pinOf(o.prevBp) });
  };
}
