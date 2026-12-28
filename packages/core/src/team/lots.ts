import { z } from 'zod';
import type { LotStore, RunStore } from './types';

const Epoch = z.object({ epoch: z.number() });
const Entry = z.object({ epoch: z.number(), value: z.unknown() });

/**
 * Kho lô của một việc cho một lượt chạy. RunStore không có xóa: "bỏ kho" là tăng epoch, bản ghi epoch cũ không còn đọc
 * được và bị ghi đè ở lần sau. Câu vừa ghi trong lượt này không được đọc lại (hỏi lại y hệt trong một lượt vẫn gọi AI).
 */
export async function openLots(store: RunStore, taskId: string): Promise<LotStore & { drop(): Promise<void> }> {
  const dir = `tmp/lots/${taskId.replace(/[^\w.-]+/g, '-')}`;
  const epoch = (await store.read(`${dir}/_epoch.json`, Epoch).catch(() => null))?.epoch ?? 0;
  const written = new Set<string>();
  let used = false;
  return {
    async get(key) {
      if (written.has(key)) return undefined;
      const e = await store.read(`${dir}/${key}.json`, Entry).catch(() => null);
      if (e?.epoch !== epoch) return undefined;
      used = true;
      return e.value;
    },
    async set(key, value) {
      written.add(key);
      used = true;
      // Kho là tối ưu: ghi hỏng thì bỏ qua, không làm hỏng việc.
      await store.write(`${dir}/${key}.json`, { epoch, value }).catch(() => undefined);
    },
    async drop() {
      if (used) await store.write(`${dir}/_epoch.json`, { epoch: epoch + 1 }).catch(() => undefined);
    },
  };
}
