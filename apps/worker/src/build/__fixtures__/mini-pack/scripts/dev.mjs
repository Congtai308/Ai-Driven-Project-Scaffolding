// dev:all giả: FE + BE (/api/health) trên cổng FAKE_FE_PORT / FAKE_BE_PORT
import { createServer } from 'node:http';
createServer((_q, s) => s.end('fe')).listen(Number(process.env.FAKE_FE_PORT ?? 3000), '127.0.0.1');
createServer((q, s) => { s.statusCode = q.url === '/api/health' ? 200 : 404; s.end('{"status":"ok"}'); }).listen(Number(process.env.FAKE_BE_PORT ?? 4000), '127.0.0.1');
