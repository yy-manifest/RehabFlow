/**
 * RehabFlow Background Worker
 *
 * BullMQ workers for:
 * - Care evaluation (interval monitoring + alert generation)
 * - Approval timeout checking
 * - Missed session detection
 * - Medication due instance generation
 *
 * All jobs use runPerTenantJob pattern with SET LOCAL.
 * No PHI in Redis payloads.
 */
import { Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';
import dotenv from 'dotenv';

dotenv.config({ path: '../../.env.local' });
dotenv.config({ path: '../../.env' });

import { runPerTenantJob } from './lib/tenant-runner';
import { evaluateTenantCare } from './jobs/care-evaluation';
import { detectMissedSessions } from './jobs/session-missed';
import { WORKER_INTERVALS } from '@rehabflow/shared';

const connection = new IORedis(process.env.REDIS_URL || 'redis://localhost:6379', {
  maxRetriesPerRequest: null,
});

// ============================================================
// Queues
// ============================================================
const careQueue = new Queue('care-evaluation', { connection });
const approvalQueue = new Queue('approval-timeout', { connection });
const sessionQueue = new Queue('session-check', { connection });

// ============================================================
// Workers
// ============================================================

// Care Evaluation Worker — runs every 5 minutes
const careWorker = new Worker('care-evaluation', async () => {
  console.log(`[WORKER] Care evaluation starting at ${new Date().toISOString()}`);
  const result = await runPerTenantJob('care-evaluation', evaluateTenantCare);
  console.log(`[WORKER] Care evaluation complete: ${result.processed} tenants, ${result.errors} errors`);
}, { connection, concurrency: 1 });

// Approval Timeout Worker — checks for expired pending programs
const approvalWorker = new Worker('approval-timeout', async () => {
  console.log(`[WORKER] Approval timeout check`);
  await runPerTenantJob('approval-timeout', async (client) => {
    // Expire programs pending > 48 hours
    const { rowCount } = await client.query(`
      UPDATE physiotherapy_programs
      SET status = 'expired', expired_at = NOW(), updated_at = NOW()
      WHERE status = 'pending_approval'
        AND submitted_at < NOW() - INTERVAL '48 hours'
    `);

    if (rowCount && rowCount > 0) {
      // Record transitions for expired programs
      await client.query(`
        INSERT INTO program_state_transitions (tenant_id, program_id, from_status, to_status, transitioned_by)
        SELECT pp.tenant_id, pp.program_id, 'pending_approval', 'expired', pp.created_by
        FROM physiotherapy_programs pp
        WHERE pp.status = 'expired'
          AND pp.expired_at >= NOW() - INTERVAL '1 minute'
      `);

      console.log(`[WORKER] ${rowCount} program(s) expired due to approval timeout`);
    }
  });
}, { connection, concurrency: 1 });

// Session Check Worker — detect missed sessions + alert
const sessionWorker = new Worker('session-check', async () => {
  console.log(`[WORKER] Session check starting`);
  const result = await runPerTenantJob('session-check', detectMissedSessions);
  console.log(`[WORKER] Session check complete: ${result.processed} tenants, ${result.errors} errors`);
}, { connection, concurrency: 1 });

// Error handlers
[careWorker, approvalWorker, sessionWorker].forEach((worker) => {
  worker.on('failed', (job, err) => {
    console.error(`[WORKER] Job ${job?.name} failed:`, err.message);
  });
  worker.on('completed', (job) => {
    // Silent completion — no PHI in logs
  });
});

// ============================================================
// Schedule recurring jobs
// ============================================================
async function scheduleJobs() {
  // Clean existing repeatable jobs
  for (const queue of [careQueue, approvalQueue, sessionQueue]) {
    const existing = await queue.getRepeatableJobs();
    for (const job of existing) {
      await queue.removeRepeatableByKey(job.key);
    }
  }

  // Care evaluation every 5 minutes
  await careQueue.add('evaluate', {}, {
    repeat: { every: WORKER_INTERVALS.CARE_EVALUATION_MS },
  });

  // Approval timeout every 15 minutes
  await approvalQueue.add('check-timeouts', {}, {
    repeat: { every: WORKER_INTERVALS.APPROVAL_CHECK_MS },
  });

  // Session check every 10 minutes
  await sessionQueue.add('check-sessions', {}, {
    repeat: { every: WORKER_INTERVALS.SESSION_CHECK_MS },
  });

  console.log(`
╔══════════════════════════════════════════════════╗
║  RehabFlow Background Worker                     ║
║  Care Evaluation:   every 5 min                  ║
║  Approval Timeout:  every 15 min                 ║
║  Session Detection: every 10 min                 ║
║  Redis: ${process.env.REDIS_URL || 'redis://localhost:6379'}       ║
╚══════════════════════════════════════════════════╝
  `);
}

scheduleJobs().catch((err) => {
  console.error('[WORKER] Failed to schedule jobs:', err);
  process.exit(1);
});

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log('[WORKER] Shutting down gracefully...');
  await careWorker.close();
  await approvalWorker.close();
  await sessionWorker.close();
  await connection.quit();
  process.exit(0);
});
