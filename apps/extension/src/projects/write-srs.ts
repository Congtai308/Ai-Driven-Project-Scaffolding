import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { AiRunConfig } from '@aipco/contracts';
import { createTeamLlm } from '@aipco/core/team';
import { providerFactory, type ProviderFor } from '../runner/ai.js';

const ONE_SHOT = [
  'Đây là một lượt duy nhất, không có người trả lời tiếp. Không hỏi lại: thay bước hỏi bằng việc tự chọn đáp án bạn đề xuất',
  'và ghi các lựa chọn đó vào mục giả định của SRS. Chỉ trả về nội dung file SRS bằng Markdown, bắt đầu bằng dòng tiêu đề "# ".',
].join(' ');

/** Một lời gọi AI (model của Spec Agent); chỉ chạy khi người dùng bấm. */
export async function writeSrs(ai: AiRunConfig, idea: { name: string; description: string }, prompt: string, providerFor: ProviderFor = providerFactory(ai)): Promise<string> {
  const llm = createTeamLlm({ models: ai.models, providerFor, onCall: () => {} });
  const user = `# Ý TƯỞNG\n- Tên đề tài: ${idea.name}\n- Mô tả: ${idea.description.trim() || '(chưa có, tự đề xuất theo tên đề tài, giữ quy mô nhỏ)'}\n\n${ONE_SHOT}`;
  const res = await llm({ promptVersion: 'srs-write.v1', system: prompt, user, maxTokens: 32_000 }, { agent: 'spec', taskId: 'srs-write', level: 'normal' });
  const text = res.text.trim().replace(/^```(?:markdown|md)?\s*\n([\s\S]*?)\n```$/, '$1').trim();
  const start = text.search(/^# /m);
  if (start < 0 || text.length - start < 500) throw new Error('AI chưa viết được SRS (trả lời không đúng dạng). Bấm thử lại.');
  return text.slice(start);
}

const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'de-tai';

export function saveSrs(dir: string, name: string, text: string): string {
  let file = join(dir, `SRS-${slug(name)}.md`);
  for (let i = 2; existsSync(file); i++) file = join(dir, `SRS-${slug(name)}-${i}.md`);
  writeFileSync(file, `${text}\n`, 'utf8');
  return file;
}
