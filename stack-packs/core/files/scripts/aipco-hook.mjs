#!/usr/bin/env node
// Hook Claude Code của AIPCO – ghi mốc thời gian + đường dẫn transcript để đo chỉ số build.
// Do AIPCO sinh – không sửa. Không bao giờ chặn Claude Code: mọi lỗi đều bỏ qua, luôn exit 0.
import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { raw += c; });
process.stdin.on('end', () => {
  try {
    const e = JSON.parse(raw || '{}');
    const root = process.env.CLAUDE_PROJECT_DIR || e.cwd || process.cwd();
    const dir = join(root, '.aipco', 'metrics');
    mkdirSync(dir, { recursive: true });
    const line = {
      t: new Date().toISOString(),
      event: e.hook_event_name,
      session: e.session_id,
      transcript: e.transcript_path,
      agentId: e.agent_id,
      agentType: e.agent_type,
      agentTranscript: e.agent_transcript_path,
      source: e.source,
      // độ dài prompt (không lưu nội dung – tránh lộ dữ liệu)
      promptChars: typeof e.prompt === 'string' ? e.prompt.length : undefined,
    };
    appendFileSync(join(dir, 'events.jsonl'), `${JSON.stringify(line)}\n`);
  } catch {
    /* bỏ qua */
  }
  process.exit(0);
});
