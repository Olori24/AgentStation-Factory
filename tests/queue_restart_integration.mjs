import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';

const repoRoot = process.cwd();
const tsxLoader = createRequire(import.meta.url).resolve('tsx');
const tempRoot = mkdtempSync(path.join(tmpdir(), 'agentstation-queue-restart-'));
const queueUrl = pathToFileURL(path.join(repoRoot, 'server/queue.ts')).href;
const dbUrl = pathToFileURL(path.join(repoRoot, 'server/db.ts')).href;
const baseEnv = {
  ...process.env,
  NODE_ENV: 'test',
  AGENTSTATION_STORAGE: process.env.AGENTSTATION_STORAGE || 'json',
  VERCEL: '0',
  JOB_LEASE_MS: '300',
};

function runChild(label, source, timeout = 15000) {
  const result = spawnSync(
    process.execPath,
    ['--import', tsxLoader, '--input-type=module', '-e', source],
    { cwd: tempRoot, env: baseEnv, encoding: 'utf8', timeout },
  );
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`${label} exited with status ${result.status ?? 'unknown'}`);
  }
}

try {
  // Process one claims the job and then exits while its worker is still running.
  runChild('crashed worker process', `
    import { jobQueue } from ${JSON.stringify(queueUrl)};
    import { db } from ${JSON.stringify(dbUrl)};
    jobQueue.registerWorker('sandbox_test', async () => new Promise(() => {}));
    jobQueue.enqueue('sandbox_test', { marker: 'survive-process-restart' }, { maxAttempts: 3 });
    const deadline = Date.now() + 10000;
    const poll = setInterval(async () => {
      const job = jobQueue.getAllJobs(10).find((item) => item.payload?.marker === 'survive-process-restart');
      if (job?.status === 'active') {
        clearInterval(poll);
        await db.flush();
        console.log(JSON.stringify({ phase: 'claimed', id: job.id, attempt: job.attempt }));
        process.exit(0);
      }
      if (Date.now() > deadline) {
        clearInterval(poll);
        console.error('Timed out waiting for the first process to claim the job');
        process.exit(1);
      }
    }, 10);
  `);

  // Ensure the persisted lease has actually expired before the recovery process starts.
  await delay(400);

  // A fresh process loads the persisted snapshot, expires the dead worker lease,
  // retries the job, and records a durable completion.
  runChild('recovery worker process', `
    import { jobQueue } from ${JSON.stringify(queueUrl)};
    import { db } from ${JSON.stringify(dbUrl)};
    jobQueue.registerWorker('sandbox_test', async (job) => ({
      recovered: true,
      marker: job.payload.marker,
    }));
    const deadline = Date.now() + 12000;
    const poll = setInterval(async () => {
      const job = jobQueue.getAllJobs(10).find((item) => item.payload?.marker === 'survive-process-restart');
      if (job?.status === 'completed') {
        clearInterval(poll);
        await db.flush();
        if (job.attempt !== 2 || job.result?.recovered !== true) {
          console.error('Unexpected recovered job state:', JSON.stringify(job));
          process.exit(1);
        }
        console.log(JSON.stringify({
          phase: 'recovered-and-completed',
          id: job.id,
          attempt: job.attempt,
          status: job.status,
          result: job.result,
        }));
        process.exit(0);
      }
      if (Date.now() > deadline) {
        clearInterval(poll);
        console.error('Timed out waiting for recovered job completion:', JSON.stringify(job));
        process.exit(1);
      }
    }, 25);
  `);

  console.log('PASS: persisted job recovered and completed by a fresh Node.js process');
} finally {
  rmSync(tempRoot, { recursive: true, force: true });
}
