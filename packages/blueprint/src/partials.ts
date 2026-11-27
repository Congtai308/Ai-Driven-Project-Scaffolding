import { z } from 'zod';
import {
  AcceptanceTest,
  ApiConventions,
  AuthContract,
  BackendId,
  Clarification,
  Endpoint,
  Entity,
  EnumDef,
  FrontendId,
  Module,
  Page,
  Requirement,
  Role,
  Seed,
  StylePreset,
  UiCommon,
} from './schema';

/** Đầu vào form của người dùng. */
export const ProjectInput = z.object({
  name: z.string().min(2).max(80),
  description: z.string().min(10).max(4000),
  /** Chỉ một stack – người dùng không chọn; giữ trường để blueprint/DB cũ vẫn đọc được. */
  frontend: FrontendId.default('react'),
  backend: BackendId.default('nestjs'),
  features: z.array(z.string().min(2)).min(1).max(60),
  stylePreset: StylePreset,
});
export type ProjectInput = z.infer<typeof ProjectInput>;

/** Đầu ra Requirement Agent (bước phân tích – trước khi người dùng xác nhận). */
export const RequirementAnalysis = z.object({
  project: z.object({
    slug: z.string().regex(/^[a-z0-9-]+$/),
    type: z.string(),
    summary: z.string(),
    goal: z.string(),
    outOfScope: z.array(z.string()).default([]),
  }),
  roles: z.array(Role).min(1),
  requirements: z.array(Requirement).min(1),
  nonFunctional: z.array(z.string()).default([]),
  modules: z.array(Module).min(1),
  clarifications: z.array(Clarification).max(10),
});
export type RequirementAnalysis = z.infer<typeof RequirementAnalysis>;

/** Đầu ra Database Agent. */
export const DataDesign = z.object({
  enums: z.array(EnumDef).default([]),
  entities: z.array(Entity).min(1),
  seed: Seed,
});
export type DataDesign = z.infer<typeof DataDesign>;

/** Đầu ra API & Frontend Agent. */
export const InterfaceDesign = z.object({
  defaults: z.record(z.string(), z.string()).default({}),
  api: ApiConventions,
  endpoints: z.array(Endpoint).min(1),
  ui: UiCommon,
  pages: z.array(Page).min(1),
  auth: AuthContract,
});
export type InterfaceDesign = z.infer<typeof InterfaceDesign>;

/** InterfaceDesign tách 2 lượt gọi để mỗi lượt nhỏ, không chạm giới hạn token khi có nhiều chức năng. */
export const InterfaceApi = InterfaceDesign.pick({ defaults: true, api: true, endpoints: true });
export const InterfaceUi = InterfaceDesign.pick({ ui: true, pages: true, auth: true });

/** Chia yêu cầu thành lô cho Test Agent (tất định – dùng chung cho chế độ mock). */
export function testBatches(requirementIds: string[], size = 4): string[][] {
  const out: string[][] = [];
  for (let i = 0; i < requirementIds.length; i += size) out.push(requirementIds.slice(i, i + size));
  out.push(['SEC']);
  return out;
}

/** Đầu ra Test Agent. */
export const TestPlan = z.object({
  tests: z.array(AcceptanceTest).min(1),
});
export type TestPlan = z.infer<typeof TestPlan>;
