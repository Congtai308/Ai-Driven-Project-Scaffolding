import { ARTIFACT_PATHS, artifactOf, type ProjectView } from '@aipco/contracts';
import { z } from 'zod';
import { loadBuildPlan } from '../runner/build-input.js';
import type { AipsoStore } from '../store/aipso-store.js';

export type ReqRow = NonNullable<ProjectView['reqs']>[number];

// Chỉ kiểm các trường dùng tới: dữ liệu dự án cũ (thiếu trường mới) vẫn hiện được tiến độ.
const SpecLite = z.object({ requirements: z.array(z.object({ id: z.string(), title: z.string(), description: z.string().default('') }).passthrough()) }).passthrough();
const ArchLite = z.object({ modules: z.array(z.object({ id: z.string(), requirements: z.array(z.string()).default([]) }).passthrough()).default([]) }).passthrough();
const TestsLite = z.object({ tests: z.array(z.object({ scope: z.string() }).passthrough()).default([]) }).passthrough();

/** Mã việc của một phần build trong TeamSnapshot (cùng cách đặt với Build Agent). */
function taskKey(p: { key: string; moduleId: string | null }): string {
  return p.key === 'foundation' ? 'build-foundation' : p.key === 'integration' ? 'build-integration' : `build-module:${p.moduleId}`;
}

/**
 * Tiến độ chức năng (M3, S2-86): requirement của Spec, module chứa nó (Kiến trúc), phần build phụ trách (kế hoạch build của
 * khung: phần sở hữu backend/src/modules/<m>/), thứ tự build, số test nghiệm thu (Agent Test). Chưa có Spec thì rỗng.
 */
export async function reqsView(dir: string, store: AipsoStore): Promise<ReqRow[]> {
  const spec = await store.readJson(ARTIFACT_PATHS.spec, artifactOf(SpecLite)).catch(() => null);
  if (!spec) return [];
  const arch = await store.readJson(ARTIFACT_PATHS.architecture, artifactOf(ArchLite)).catch(() => null);
  const tests = await store.readJson(ARTIFACT_PATHS.tests, artifactOf(TestsLite)).catch(() => null);
  const loaded = await loadBuildPlan(dir, store).catch(() => null);
  const moduleOf = new Map<string, string>();
  for (const m of arch?.data.modules ?? []) for (const r of m.requirements) if (!moduleOf.has(r)) moduleOf.set(r, m.id);
  const parts = loaded ? [loaded.plan.foundation, ...loaded.plan.modules, loaded.plan.integration] : [];
  const partIndex = (m: string | null): number => {
    if (!m || !parts.length) return -1;
    const i = parts.findIndex((p) => p.moduleId === m || p.zone.includes(`backend/src/modules/${m}/**`));
    return i;
  };
  const count = new Map<string, number>();
  for (const t of tests?.data.tests ?? []) count.set(t.scope, (count.get(t.scope) ?? 0) + 1);
  return spec.data.requirements.map((r, i) => {
    const module = moduleOf.get(r.id) ?? null;
    const pi = partIndex(module);
    // Requirement không thuộc module nào (hoặc module không có phần riêng) do phần tích hợp làm.
    const part = parts.length ? taskKey(pi >= 0 ? parts[pi]! : parts[parts.length - 1]!) : null;
    return { id: r.id, title: r.title, desc: r.description, module, part, order: (pi >= 0 ? pi : parts.length) * 1000 + i, tests: count.get(r.id) ?? 0 };
  });
}
