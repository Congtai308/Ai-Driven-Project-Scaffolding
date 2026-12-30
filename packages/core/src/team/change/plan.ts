import type { Blueprint } from '@aipco/blueprint';
import type { Acceptance, ArchitectureDoc, ArchReview, ChangeIntake, ChangeRequest, CriticReview, DomainModel, G3Report, SpecDoc, UiDirections, UiDoc } from '@aipco/contracts';
import type { TeamInput } from '../agents/analysis';
import type { DesignBundle } from '../agents/build';
import { uxPagesChangeRun, type UxOptions } from '../agents/ux';
import type { TeamTask } from '../types';
import { scaffoldChangeRun } from './khung-patch';
import { patchAcceptRun, patchArchRun, patchCriticRun, patchDomainRun, patchSpecRun } from './patch-analysis';
import type { ChangeRun } from './patch-build';
import { patchDesignRun } from './patch-design';

/**
 * Kế hoạch yêu cầu bổ sung = đúng các việc của luồng chính (giữ id, đầu vào, đầu ra, phiên bản, userInput, cổng), chỉ thay
 * cách chạy: 'keep' trả kết quả trước CR, hàm vá chỉ làm phần chênh, việc không có trong runs chạy như thường. Engine ghi
 * mã băm đầu vào như luồng chính nên sau CR chạy lại luồng chính thì mọi việc bỏ qua.
 */
export function changeTasks(main: TeamTask[], runs: Map<string, ChangeRun>, prev: Map<string, unknown>): TeamTask[] {
  return main.map((t) => {
    const r = runs.get(t.id);
    if (!r) return t;
    if (r === 'keep') {
      if (!prev.has(t.output.kind)) throw new Error(`Yêu cầu bổ sung: giữ "${t.id}" nhưng không có kết quả trước (${t.output.kind})`);
      const data = prev.get(t.output.kind);
      return { ...t, run: async () => data } as TeamTask;
    }
    return { ...t, run: r } as TeamTask;
  });
}

export interface ChangeRunsInput {
  /** Đầu vào đã áp CR (features có chức năng mới, changes có CR này). */
  input: TeamInput;
  cr: ChangeRequest;
  intake: ChangeIntake;
  /** Artifact trước CR. */
  prev: {
    spec: SpecDoc;
    domain: DomainModel;
    acceptance?: Acceptance;
    criticReview?: CriticReview;
    archReview?: ArchReview;
    architecture: ArchitectureDoc;
    design: DesignBundle;
    uiDirection?: UiDirections;
    ui?: UiDoc;
    g3?: G3Report;
  };
  prevBp: Blueprint;
  ux?: Omit<UxOptions, 'topic'>;
  khung: Omit<Parameters<typeof scaffoldChangeRun>[0], 'input' | 'prevBp'>;
}

/**
 * Cách chạy từng việc (tới dựng khung) của một yêu cầu bổ sung. Việc không có ở đây chạy như thường (đề xuất, chốt, chấm
 * điểm, duyệt…: đầu vào không đổi thì tự bỏ qua). Build tính riêng sau khi có khung mới (changeBuildRuns).
 */
export function changeRunsFor(o: ChangeRunsInput): { runs: Map<string, ChangeRun>; prev: Map<string, unknown> } {
  const runs = new Map<string, ChangeRun>();
  const prev = new Map<string, unknown>();
  const keep = (id: string, kind: string, data: unknown) => {
    if (data === undefined) return;
    prev.set(kind, data);
    runs.set(id, 'keep');
  };
  runs.set('spec', patchSpecRun(o.prev.spec, o.intake, o.cr));
  runs.set('domain', patchDomainRun(o.prev.domain, o.prev.spec));
  if (o.prev.acceptance) runs.set('accept', patchAcceptRun(o.prev.acceptance, o.prev.spec));
  if (o.prev.criticReview) runs.set('critic', patchCriticRun(o.prev.criticReview, o.prev.spec));
  runs.set('arch', patchArchRun(o.prev.architecture));
  keep('arch-review', 'archReview', o.prev.archReview);
  runs.set('design', patchDesignRun({ prev: o.prev.design, prevSpec: o.prev.spec, prevDomain: o.prev.domain, prevBp: o.prevBp, input: o.input }));
  keep('ux-direction', 'uiDirection', o.prev.uiDirection);
  if (o.ux && o.prev.ui) runs.set('ux-pages', uxPagesChangeRun({ ...o.ux, topic: o.input.topic, srsDesign: o.input.srsDesign, uiColors: o.input.uiColors }, o.prev.ui, o.intake.uiTargets, o.cr.text));
  runs.set('scaffold', scaffoldChangeRun({ ...o.khung, input: o.input, prevBp: o.prevBp }));
  // Khung đã build: G3 (chạy thử khung trống) không còn ý nghĩa; G4 sau từng phần build kiểm thay.
  keep('g3', 'g3', o.prev.g3);
  return { runs, prev };
}
