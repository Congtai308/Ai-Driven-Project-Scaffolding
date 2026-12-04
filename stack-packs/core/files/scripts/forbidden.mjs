#!/usr/bin/env node
// Quét cú pháp cấm trong source (R-NOTE-3). Do AIPSO sinh – không sửa.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const rules = JSON.parse(readFileSync('forbidden-patterns.json', 'utf8'));
const roots = ['frontend', 'backend'];
const skip = new Set(['node_modules', 'dist', 'generated', '.vite', 'coverage']);
const hits = [];

function walk(dir) {
  let entries = [];
  try { entries = readdirSync(dir); } catch { return; }
  for (const name of entries) {
    if (skip.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) { walk(p); continue; }
    for (const r of rules) {
      if (!r.files.some((ext) => name.endsWith(ext))) continue;
      const re = new RegExp(r.pattern, 'm');
      const text = readFileSync(p, 'utf8');
      if (re.test(text)) hits.push(`${relative('.', p)}: [${r.id}] ${r.message} → ${r.correct}`);
    }
  }
}
roots.forEach(walk);
if (hits.length) { console.error(hits.join('\n')); process.exit(1); }
console.log('forbidden-patterns: sạch');
