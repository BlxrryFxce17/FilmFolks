import { spawn } from 'node:child_process';

const children = [
  spawn(process.execPath, ['backend/server.js'], { stdio: 'inherit' }),
  spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'frontend', '--host'], { cwd: process.cwd(), stdio: 'inherit' }),
];
function stop() { for (const proc of children) proc.kill(); }
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
for (const proc of children) proc.on('exit', code => { if (code) process.exitCode = code; stop(); });
