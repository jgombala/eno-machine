import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const root = resolve(__dirname, '..');

const superdirt = spawn('bash', ['scripts/start-superdirt.sh'], {
  cwd: root,
  stdio: 'inherit',
});

const drift = spawn('npm', ['run', 'dev'], {
  cwd: root,
  stdio: 'inherit',
});

const shutdown = (signal) => {
  if (superdirt.pid) {
    superdirt.kill(signal);
  }
  if (drift.pid) {
    drift.kill(signal);
  }
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

superdirt.on('exit', (code) => {
  if (code !== 0) {
    process.exitCode = code ?? 1;
  }
  shutdown('SIGTERM');
});

drift.on('exit', (code) => {
  if (code !== 0) {
    process.exitCode = code ?? 1;
  }
  shutdown('SIGTERM');
});
