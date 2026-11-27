#!/usr/bin/env node
// Bật database cho dev/test. Do AIPCO sinh – không sửa.
// - Máy thường: docker compose up -d --wait
// - Dev Container: database đã chạy sẵn trong container → chỉ chờ port
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import net from 'node:net';

const cfg = JSON.parse(readFileSync(new URL('./doctor.config.json', import.meta.url), 'utf8'));
const port = cfg.ports.database;

const open = () => new Promise((resolve) => {
  const s = net.connect({ port, host: '127.0.0.1' }).once('connect', () => { s.end(); resolve(true); }).once('error', () => resolve(false));
});

if (process.env.AIPCO_DEVCONTAINER !== '1') {
  execSync('docker compose up -d --wait', { stdio: 'inherit' });
}
for (let i = 0; i < 60; i += 1) {
  if (await open()) { console.log(`Database sẵn sàng (port ${port})`); process.exit(0); }
  await new Promise((r) => setTimeout(r, 1000));
}
console.error(`Database không phản hồi ở port ${port} sau 60 giây`);
process.exit(1);
