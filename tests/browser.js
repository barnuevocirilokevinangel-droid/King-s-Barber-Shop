import { spawn } from 'node:child_process';
import { start } from './local.js';
import { database } from '../server/access.js';
const server = await start();
try {
  const run = spawn('python', ['tests/smoke.py'], { stdio: 'inherit', env: { ...process.env } });
  process.exitCode = await new Promise((resolve) => run.on('exit', (code) => resolve(code ?? 1)));
} finally {
  await server.close();
  await database().terminate();
}
