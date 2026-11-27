/** DAG executor tối giản: chạy song song các node đã đủ phụ thuộc, dừng ngay khi có lỗi. */
export interface DagNode<C> {
  id: string;
  deps: string[];
  run: (ctx: C) => Promise<void>;
}

export interface DagHooks {
  onStart?: (id: string) => void | Promise<void>;
  onDone?: (id: string, ms: number) => void | Promise<void>;
}

export async function runDag<C>(nodes: DagNode<C>[], ctx: C, hooks: DagHooks = {}, concurrency = 4): Promise<void> {
  const ids = new Set(nodes.map((n) => n.id));
  for (const n of nodes) for (const d of n.deps) if (!ids.has(d)) throw new Error(`Node ${n.id} phụ thuộc node không tồn tại ${d}`);
  const done = new Set<string>();
  const running = new Map<string, Promise<void>>();
  const pending = [...nodes];

  while (pending.length || running.size) {
    const ready = pending.filter((n) => n.deps.every((d) => done.has(d)));
    if (!ready.length && !running.size) throw new Error(`Phụ thuộc vòng: ${pending.map((n) => n.id).join(', ')}`);
    for (const n of ready.slice(0, Math.max(0, concurrency - running.size))) {
      pending.splice(pending.indexOf(n), 1);
      const started = Date.now();
      const p = (async () => {
        await hooks.onStart?.(n.id);
        await n.run(ctx);
        await hooks.onDone?.(n.id, Date.now() - started);
        done.add(n.id);
      })();
      running.set(n.id, p.finally(() => running.delete(n.id)));
    }
    if (running.size) await Promise.race(running.values());
  }
}
