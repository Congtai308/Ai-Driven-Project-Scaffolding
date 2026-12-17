import type { Blueprint } from '@aipco/blueprint';
import type { SpecDoc } from '@aipco/contracts';
import { pinOf } from '../../assemble/modules';
import { changeData, type TeamInput } from '../agents/analysis';
import { DesignBundle, designInputs } from '../agents/build';
import { answerMap, projectInput, toAnalysis } from '../agents/convert';
import { actorsFrom, domainToData } from '../agents/data';
import { designByModule } from '../design/by-module';
import { loadComposedPack } from '../../packs';
import { findCombo } from '@aipco/blueprint';
import type { AgentContext } from '../types';
import { changedRequirements } from './affected';

/**
 * Thiết kế của yêu cầu bổ sung (S2-78): phân tích và dữ liệu tính lại bằng code như luồng chính; API và trang dùng chính
 * cách thiết kế theo module của luồng chính nhưng CHỈ cho module có requirement thêm/sửa/bỏ và module mới; module khác
 * giữ nguyên từng byte (không gọi AI), lượt nền lấy từ bản trước. Kết quả mang ghim bố cục của bản trước (mã task, vùng
 * sở hữu của module cũ không đổi). Cổng G2 của việc Thiết kế vẫn chạy như luồng chính.
 */
export function patchDesignRun(o: { prev: DesignBundle; prevSpec: SpecDoc; prevBp: Blueprint; input: TeamInput; packsDir?: string }): (ctx: AgentContext) => Promise<DesignBundle> {
  return async (ctx) => {
    const i = designInputs(ctx.inputs);
    const analysis = toAnalysis(i.proposal, i.confirmed, i.spec, i.domain, i.acceptance, i.architecture);
    const { data } = domainToData(i.domain);
    // Giống luồng chính: entity User thêm cho đăng nhập thuộc module auth.
    const owner = analysis.modules.find((m) => m.id === 'auth') ?? analysis.modules[0]!;
    if (data.entities.some((e) => e.name === 'User') && !analysis.modules.some((m) => (m.entities ?? []).includes('User'))) owner.entities = ['User', ...(owner.entities ?? [])];
    const ch = changedRequirements(o.prevSpec, i.spec);
    const touched = new Set([...ch.added, ...ch.modified, ...ch.removed]);
    const before = new Set(o.prevBp.modules.map((m) => m.id));
    const prevReqs = new Map(o.prevBp.modules.map((m) => [m.id, m.requirements]));
    // Module thiết kế lại: module mới, module có requirement đổi (bản mới hoặc bản trước).
    const redo = new Set(analysis.modules.filter((m) => !before.has(m.id) || [...(m.requirements ?? []), ...(prevReqs.get(m.id) ?? [])].some((r) => touched.has(r))).map((m) => m.id));
    const keep = new Set(analysis.modules.map((m) => m.id).filter((id) => !redo.has(id)));
    const pack = loadComposedPack(findCombo('react', 'nestjs').packId, o.packsDir);
    const extra = { moHinhNghiepVu: i.domain, kienTruc: { mau: i.architecture.pattern, modules: i.architecture.modules }, luongManHinh: i.acceptance.flows, ...changeData(o.input) };
    const iface = redo.size
      ? await designByModule(ctx, { project: projectInput(o.input.topic, i.confirmed), analysis, data, answers: answerMap(i.confirmed), ports: pack.urls, extra, reuse: { iface: o.prev.iface, keep } })
      : { ...o.prev.iface };
    iface.auth = { ...iface.auth, actors: actorsFrom(data.seed.accounts, i.domain.roles) };
    return DesignBundle.parse({ analysis, data, iface, layoutPin: pinOf(o.prevBp) });
  };
}
