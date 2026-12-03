// Sinh docs/agents/ từ hồ sơ Agent (packages/core/src/team/profiles.ts): npm run agents:doc
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describeAgents } from '../src/team/describe';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'docs', 'agents');
mkdirSync(dir, { recursive: true });
const docs = describeAgents();
for (const [name, text] of Object.entries(docs)) writeFileSync(join(dir, name), text, 'utf8');
console.log(`Đã sinh ${Object.keys(docs).length} file vào docs/agents/`);
