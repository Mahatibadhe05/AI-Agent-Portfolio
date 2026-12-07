import { spawn, spawnSync } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';

const root = process.cwd();
const tsxCli = path.join(root, 'node_modules', 'tsx', 'dist', 'cli.mjs');
const viteCli = path.join(root, 'node_modules', 'vite', 'bin', 'vite.js');

export function checkPortAvailable(port, host = '127.0.0.1') {
  return new Promise((resolve) => {
    const tester = net.createServer();
    tester.once('error', (err) => {
      resolve(err.code === 'EADDRINUSE' ? false : false);
    });
    tester.once('listening', () => {
      tester.close(() => resolve(true));
    });
    tester.listen(port, host);
  });
}

export function killManagedChildTree(child) {
  if (!child || child.killed || child.exitCode !== null || !child.pid) {
    return;
  }

  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], {
      stdio: 'ignore',
    });
    return;
  }

  try {
    process.kill(-child.pid, 'SIGTERM');
  } catch {
    child.kill('SIGTERM');
  }
}

async function main() {
  const backendHost = process.env.BACKEND_HOST || '127.0.0.1';
  const backendPort = Number(process.env.PORT || process.env.BACKEND_PORT || 8000);
  const frontendPort = 3000;

  const backendFree = await checkPortAvailable(backendPort, backendHost);
  if (!backendFree) {
    console.error(
      `[dev:all] Port ${backendPort} (${backendHost}) is already in use. Stop the process holding port ${backendPort} and try again.`
    );
    process.exit(1);
  }

  const frontendFree = await checkPortAvailable(frontendPort, '0.0.0.0');
  if (!frontendFree) {
    console.error(
      `[dev:all] Port ${frontendPort} is already in use. Stop the process holding port ${frontendPort} and try again.`
    );
    process.exit(1);
  }

  const managedChildren = [];
  let isShuttingDown = false;

  function shutdown(exitCode = 0) {
    if (isShuttingDown) return;
    isShuttingDown = true;
    for (const child of managedChildren) {
      killManagedChildTree(child);
    }
    process.exit(exitCode);
  }

  function launch(name, scriptPath, args) {
    const child = spawn(process.execPath, [scriptPath, ...args], {
      stdio: ['ignore', 'inherit', 'inherit'],
      detached: process.platform !== 'win32',
    });
    managedChildren.push(child);

    child.on('exit', (code) => {
      if (!isShuttingDown) {
        if (code !== null && code !== 0) {
          console.error(`[${name}] exited unexpectedly with code ${code}. Stopping managed dev processes.`);
          shutdown(code);
        } else {
          shutdown(0);
        }
      }
    });
    return child;
  }

  launch('backend', tsxCli, ['watch', 'server/index.ts']);
  launch('frontend', viteCli, ['--port=3000', '--host=0.0.0.0']);

  process.on('SIGINT', () => shutdown(0));
  process.on('SIGTERM', () => shutdown(0));
  process.on('exit', () => {
    for (const child of managedChildren) {
      killManagedChildTree(child);
    }
  });
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  main().catch((err) => {
    console.error('[dev:all] Fatal startup error:', err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
