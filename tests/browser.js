import { spawn } from 'node:child_process';
import { start } from './local.js';
import { database } from '../server/access.js';
const server = await start();
try {
  for (const script of ['tests/smoke.py', 'tests/motion.py']) {
    const run = spawn('python', [script], { stdio: 'inherit', env: { ...process.env } });
    process.exitCode = await new Promise((resolve) => run.on('exit', (code) => resolve(code ?? 1)));
    if (process.exitCode) break;
  }
} finally {
  await server.close();
  await database().terminate();
}
