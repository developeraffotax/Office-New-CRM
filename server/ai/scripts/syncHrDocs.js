// ai/scripts/syncHrDocs.js — refresh the knowledge base from the Google Docs linked on HR tasks.
// The link is read from each HR task's productLink field (not docLink).
//
//   node ai/scripts/syncHrDocs.js                 check every HR task, re-index only the docs that changed
//   node ai/scripts/syncHrDocs.js --dry-run       report what would change (no downloads, no writes)
//   node ai/scripts/syncHrDocs.js --ref 123       only HR task number 123
//   node ai/scripts/syncHrDocs.js --force         re-index everything, even docs that look unchanged
//   node ai/scripts/syncHrDocs.js --preview 123   download that task's doc and print the cleaned text (writes nothing)
//   options: --concurrency 4   --no-lock
//
// Schedule it (every 30 min) with cron or PM2, see the notes that came with this file.
import "../mcp/env.js"; // keep first: loads server/.env before the AI modules read process.env
import mongoose from "mongoose";
import IORedis from "ioredis";
import { connectDB } from "../../config/db.js";
import { syncHrDocs, previewHrDoc } from "../services/hrDocs.sync.js";
import { chunkText } from "../rag/chunk.js";

// ---- EDIT: your Mongoose model files, relative to this file (same idea as ai/mcp/bootstrap.js) ----
const HR_MODEL_FILES = ["../../models/hrModel.js"]; // required: the HR model
const OPTIONAL_MODEL_FILES = [
  // Only used to put department / product / role names into the chunk text. Leave empty to skip.
  // "../../models/hrProductModel.js",
  // "../../models/hrRoleModel.js",
  // "../../models/departmentModel.js",
];

const args = process.argv.slice(2);
const has = (f) => args.includes(f);
const val = (f) => (args.includes(f) ? args[args.indexOf(f) + 1] : undefined);
const num = (f) => {
  const v = val(f);
  if (v === undefined) return undefined;
  const n = Number(v);
  if (!Number.isFinite(n)) {
    console.error(`${f} needs a number.`);
    process.exit(1);
  }
  return n;
};

async function loadModels() {
  for (const file of HR_MODEL_FILES) {
    try {
      await import(file);
    } catch (e) {
      console.error(`Could not load ${file}: ${e.message}\nSet HR_MODEL_FILES at the top of ai/scripts/syncHrDocs.js to your HR model file.`);
      process.exit(1);
    }
  }
  for (const file of OPTIONAL_MODEL_FILES) await import(file).catch((e) => console.warn(`[hr sync] skipped ${file}: ${e.message}`));
}

// One run at a time, so two cron ticks can't embed the same docs twice. Fails open if Redis is down.
const LOCK_KEY = "ai:hr-docs-sync:lock";
async function acquireLock() {
  const redis = new IORedis(process.env.REDIS_URL || "redis://127.0.0.1:6379", { maxRetriesPerRequest: 1, retryStrategy: () => null });
  redis.on("error", () => {});
  const token = `${process.pid}-${Date.now()}`;
  try {
    const ok = await redis.set(LOCK_KEY, token, "EX", 2 * 3600, "NX");
    return {
      acquired: ok === "OK",
      release: async () => {
        try {
          if ((await redis.get(LOCK_KEY)) === token) await redis.del(LOCK_KEY);
        } finally {
          redis.disconnect();
        }
      },
    };
  } catch {
    console.warn("[hr sync] Redis unavailable, running without a lock.");
    redis.disconnect();
    return { acquired: true, release: async () => {} };
  }
}

function printSummary(r) {
  const line = (k, v) => console.log(`  ${k.padEnd(22)} ${v}`);
  console.log(`\nHR doc sync ${r.dryRun ? "(dry run) " : ""}finished in ${r.seconds}s`);
  line("HR tasks", r.tasks);
  line("with a Google Doc link", r.withDocLink);
  line("without a link", r.noDocLink);
  line("link not recognised", r.unsupportedLink);
  line("unchanged", r.unchanged);
  line(r.dryRun ? "would create" : "created", r.created);
  line(r.dryRun ? "would update" : "updated", r.updated);
  line(r.dryRun ? "would remove" : "removed", r.removed);
  line("problems", r.errors.length);
  if (r.dryRun && r.changes.length) {
    console.log("\nChanges:");
    r.changes.slice(0, 50).forEach((c) => console.log(`  #${c.ref}  ${c.action}`));
    if (r.changes.length > 50) console.log(`  … and ${r.changes.length - 50} more`);
  }
  if (r.errors.length) {
    console.log("\nProblems:");
    r.errors.slice(0, 40).forEach((e) => console.log(`  #${e.ref} ${e.title}: ${e.message}`));
    if (r.errors.length > 40) console.log(`  … and ${r.errors.length - 40} more`);
  }
}

let lock;
let code = 0;
try {
  await loadModels();
  await connectDB();

  if (has("--preview")) {
    const p = await previewHrDoc(num("--preview"));
    console.log(`HR #${p.task.hrTaskRef} ${p.task.title}\nDoc ${p.docId} (modified ${p.meta.modifiedTime})`);
    console.log(`Export: ${p.rawChars} chars → ${p.text.length} chars after cleaning → ${chunkText(p.text).length} chunk(s)\n`);
    console.log(p.text.slice(0, 1500) + (p.text.length > 1500 ? "\n…" : ""));
  } else {
    if (!has("--no-lock")) {
      lock = await acquireLock();
      if (!lock.acquired) {
        console.log("[hr sync] another run is in progress (use --no-lock if a crashed run left the lock behind). Exiting.");
        process.exit(0);
      }
    }
    const summary = await syncHrDocs({ dryRun: has("--dry-run"), force: has("--force"), ref: num("--ref"), concurrency: num("--concurrency") || 4 });
    printSummary(summary);
  }
} catch (err) {
  console.error("[hr sync] failed:", err.message);
  code = 1;
} finally {
  await lock?.release();
  await mongoose.disconnect();
}
process.exit(code);