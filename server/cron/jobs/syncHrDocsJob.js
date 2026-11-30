// cron/jobs/syncHrDocsJob.js — keeps the knowledge base in step with the Google Docs linked on HR tasks.
// Runs INSIDE the main server (the in-process version of ai/scripts/syncHrDocs.js), so it never calls
// process.exit() or mongoose.disconnect(), and it reuses the server's Mongo and Redis connections.
//
// Wire it in cron/index.js:   import { scheduleHrDocsSync } from "./jobs/syncHrDocsJob.js";   ...   scheduleHrDocsSync();
//
// Optional env:
//   HR_SYNC_CRON=*/30 * * * *   schedule (default: every 30 minutes)
//   HR_SYNC_ENABLED=false       switch the job off without touching code
//   HR_SYNC_ON_START=true       also run once, 30 seconds after boot (default: off; a sync only re-indexes changed docs)
// Needs (same as the script): GOOGLE_SERVICE_ACCOUNT_FILE or GOOGLE_SERVICE_ACCOUNT_JSON.
import cron from "node-cron";
import { connection as redis } from "../../utils/ioredis.js";

const LOCK_KEY = "ai:hr-docs-sync:lock"; // same key as ai/scripts/syncHrDocs.js, so a manual run and this job never overlap
const LOCK_TTL_SECONDS = 2 * 3600; // a crashed run can't block syncs for longer than this
const DEFAULT_SCHEDULE = "*/30 * * * *";

let running = false; // stops two ticks of THIS process overlapping (e.g. a long first sync)

function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`timed out after ${ms}ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// Returns null if another process holds the lock, otherwise { release }. Fails open if Redis is down,
// like the script does: a missing lock is better than a sync that never runs.
async function acquireLock() {
  const noLock = { release: async () => {} };
  if (redis?.status !== "ready") {
    console.warn(`[hr sync] Redis is not ready (${redis?.status ?? "no connection"}), running without a lock.`);
    return noLock; // no command is sent, so nothing can be queued and set the lock later
  }
  const token = `${process.pid}-${Date.now()}`;
  try {
    const ok = await withTimeout(redis.set(LOCK_KEY, token, "EX", LOCK_TTL_SECONDS, "NX"), 3000);
    if (ok !== "OK") return null;
  } catch (err) {
    console.warn(`[hr sync] could not take the Redis lock (${err.message}), running without it.`);
    return noLock;
  }
  return {
    release: async () => {
      try {
        // only delete our own lock, never one a newer run took after ours expired
        if ((await withTimeout(redis.get(LOCK_KEY), 3000)) === token) await redis.del(LOCK_KEY);
      } catch {
        /* the lock expires on its own */
      }
    },
  };
}

/**
 * One sync pass. Never throws and never exits the process. Safe to call by hand (e.g. from an admin route).
 * @param {object} options  passed to syncHrDocs: { dryRun, force, ref, concurrency }
 * @returns the sync summary, or null if the run was skipped or failed
 */
export async function runHrDocsSync(options = {}) {
  if (running) {
    console.log("[hr sync] previous run is still going, skipping this one.");
    return null;
  }
  running = true;
  let lock = null;
  try {
    // Loaded here, not at the top of the file: ai/config.js and hrDocs.sync.js read process.env when first
    // imported, and index.js calls dotenv.config() AFTER its imports. By the time a run starts, env is loaded.
    const { syncHrDocs } = await import("../../ai/services/hrDocs.sync.js");

    lock = await acquireLock();
    if (!lock) {
      console.log("[hr sync] another process is syncing (lock held), skipping this one.");
      return null;
    }

    const r = await syncHrDocs({ concurrency: 4, ...options });
    console.log(
      `[hr sync] ${r.dryRun ? "dry run, " : ""}done in ${r.seconds}s: ${r.tasks} HR tasks, ${r.withDocLink} with a doc, ` +
        `${r.created} created, ${r.updated} updated, ${r.removed} removed, ${r.unchanged} unchanged, ${r.errors.length} problems`
    );
    for (const e of r.errors.slice(0, 5)) console.warn(`[hr sync]   #${e.ref} ${e.title}: ${e.message}`);
    if (r.errors.length > 5) console.warn(`[hr sync]   … and ${r.errors.length - 5} more problems`);
    return r;
  } catch (err) {
    console.error("[hr sync] failed:", err.message);
    return null;
  } finally {
    await lock?.release();
    running = false;
  }
}

/**
 * Register the cron job. Call once from setupCronJobs().
 * Returns the node-cron task (call .stop() to cancel), or null if it was not scheduled.
 */
export function scheduleHrDocsSync({
  schedule = process.env.HR_SYNC_CRON || DEFAULT_SCHEDULE,
  runOnStart = process.env.HR_SYNC_ON_START === "true",
} = {}) {
  if (process.env.HR_SYNC_ENABLED === "false") {
    console.log("[hr sync] disabled (HR_SYNC_ENABLED=false), not scheduling.");
    return null;
  }
  if (!process.env.GOOGLE_SERVICE_ACCOUNT_FILE && !process.env.GOOGLE_SERVICE_ACCOUNT_JSON) {
    console.warn("[hr sync] not scheduled: set GOOGLE_SERVICE_ACCOUNT_FILE or GOOGLE_SERVICE_ACCOUNT_JSON to enable it.");
    return null;
  }
  if (!cron.validate(schedule)) {
    console.error(`[hr sync] not scheduled: "${schedule}" is not a valid cron expression (HR_SYNC_CRON).`);
    return null;
  }

  const task = cron.schedule(schedule, () => {
    console.log("🕒 Running HR docs sync...");
    runHrDocsSync(); // never rejects
  });
  console.log(`[hr sync] scheduled: ${schedule}`);

  if (runOnStart) setTimeout(() => runHrDocsSync(), 30_000);
  return task;
}