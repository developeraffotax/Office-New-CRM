// ai/services/hrDocs.sync.js
// Keeps the knowledge base in step with the Google Doc linked from every HR task. The link is read from HR.productLink
// (that is where the Google Doc link is pasted); HR.docLink is not used.
//
// One run:
//   1. loads all HR tasks and the sync records from the last run,
//   2. asks Drive for each doc's modifiedTime (cheap, no download),
//   3. exports only the docs that changed (as Markdown), cleans the text and compares a hash,
//   4. re-chunks + re-embeds only docs whose text really changed (new chunks first, old ones deleted after),
//   5. removes the chunks of docs that were trashed, unlinked, or whose HR task was deleted.
//
// Run it with ai/scripts/syncHrDocs.js. Read-only towards Google (drive.readonly) and towards the HR collection.
import { createHash } from "node:crypto";
import mongoose from "mongoose";
import { google } from "googleapis";
import { KbProject, KbProduct, KbDocument, KbChunk } from "../models/kb.models.js";
import { HrDocSync } from "../models/hrdoc.models.js";
import { writeChunks } from "../rag/ingest.js";

const DOC_MIME = "application/vnd.google-apps.document";
const PROJECT_NAME = process.env.HR_KB_PROJECT || "HR Tasks";
const PRODUCT_NAME = process.env.HR_KB_PRODUCT || "HR Task Docs";
// Only used when the product is first created. Afterwards change access in the KB admin screen (it updates the chunks).
const ALLOWED_ROLES = (process.env.HR_KB_ALLOWED_ROLES || "").split(",").map((s) => s.trim()).filter(Boolean);

const sha = (s) => createHash("sha256").update(String(s)).digest("hex");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clip = (s, n) => (String(s).length > n ? `${String(s).slice(0, n - 1)}…` : String(s));

// ---------- pure helpers ----------
/** Google file id from a docs.google.com / drive.google.com link. null if the link isn't recognisable. */
export function parseDocId(link) {
  const s = String(link || "").trim();
  if (!s) return null;
  const m =
    s.match(/\/document\/(?:u\/\d+\/)?d\/([a-zA-Z0-9_-]{15,})/) ||
    s.match(/\/file\/d\/([a-zA-Z0-9_-]{15,})/) ||
    s.match(/[?&]id=([a-zA-Z0-9_-]{15,})/);
  return m ? m[1] : null;
}

/** Markdown export → plain readable text for chunking. Drops embedded images (they are base64 blobs). */
export function cleanMarkdown(md) {
  return String(md ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/^\[[^\]\n]+\]:\s*<?data:[^\n]*$/gm, "") // image data blocks the export puts at the end
    .replace(/!\[[^\]\n]*\]\(\s*<?data:[^)\n]*\)/g, "") // inline base64 images
    .replace(/!\[[^\]\n]*\]\[[^\]\n]*\]/g, "") // reference-style images
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const labelFor = (task) => `HR #${task.hrTaskRef} · ${clip(task.title, 110)}`;

/** Repeated on every chunk so each one is self-describing and carries the link users can open. */
function headerFor(task, names, link) {
  const meta = [
    names.department.get(String(task.department)) && `Department: ${names.department.get(String(task.department))}`,
    names.product.get(String(task.product)) && `Product: ${names.product.get(String(task.product))}`,
    names.role.get(String(task.hrRole)) && `Role: ${names.role.get(String(task.hrRole))}`,
  ].filter(Boolean);
  return [`HR task #${task.hrTaskRef}: ${task.title}`, meta.join(" · "), `Google Doc: ${link}`].filter(Boolean).join("\n");
}

// ---------- Mongo helpers ----------
/** A model registered under any of these names (case-insensitive), or null. */
function registered(...wanted) {
  const all = mongoose.modelNames();
  const hit = wanted.map((w) => all.find((n) => n.toLowerCase() === w.toLowerCase())).find(Boolean);
  return hit ? mongoose.model(hit) : null;
}

/** Display names for department / product / role ids. Missing models just mean those labels are left out. */
async function loadNames(tasks) {
  const one = async (modelNames, field, key) => {
    const M = registered(...modelNames);
    const ids = [...new Set(tasks.map((t) => t[key]).filter(Boolean).map(String))];
    if (!M || !ids.length) return new Map();
    const docs = await M.find({ _id: { $in: ids } }).select(field).lean();
    return new Map(docs.map((d) => [String(d._id), d[field] ?? null]));
  };
  const [department, product, role] = await Promise.all([
    one(["departments", "department"], "name", "department"), // field name not verified: the departments model wasn't shared
    one(["hrProduct"], "name", "product"),
    one(["hrRole"], "roleName", "hrRole"),
  ]);
  return { department, product, role };
}

async function ensureProduct() {
  const project = (await KbProject.findOne({ name: PROJECT_NAME })) || (await KbProject.create({ name: PROJECT_NAME, description: "Google Docs linked from HR tasks (managed by the HR doc sync)." }));
  let product = await KbProduct.findOne({ projectId: project._id, name: PRODUCT_NAME });
  product ||= await KbProduct.create({ projectId: project._id, name: PRODUCT_NAME, description: "", allowedRoles: ALLOWED_ROLES });
  return KbProduct.findById(product._id).populate("projectId", "name");
}

// ---------- Google Drive ----------
function createDrive() {
  const json = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  const keyFile = process.env.GOOGLE_SERVICE_ACCOUNT_FILE;
  if (!json && !keyFile) throw new Error("Set GOOGLE_SERVICE_ACCOUNT_FILE (path to the service-account key file) or GOOGLE_SERVICE_ACCOUNT_JSON.");
  const auth = new google.auth.GoogleAuth({
    ...(json ? { credentials: JSON.parse(json) } : { keyFile }),
    scopes: ["https://www.googleapis.com/auth/drive.readonly"],
  });
  return { drive: google.drive({ version: "v3", auth }), auth };
}

const statusOf = (e) => Number(e?.code) || e?.response?.status || e?.status;
function retryable(e) {
  const s = statusOf(e);
  if ([429, 500, 502, 503, 504].includes(s)) return true;
  if (s === 403) return /rate.?limit|quota/i.test(JSON.stringify(e?.errors ?? e?.message ?? ""));
  return ["ECONNRESET", "ETIMEDOUT", "EAI_AGAIN"].includes(e?.code);
}
async function withRetry(fn, tries = 5) {
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if (i >= tries - 1 || !retryable(e)) throw e;
      await sleep(1000 * 2 ** i + Math.random() * 500);
    }
  }
}

const getMeta = (drive, fileId) =>
  withRetry(() => drive.files.get({ fileId, fields: "id,name,mimeType,modifiedTime,trashed", supportsAllDrives: true })).then((r) => r.data);

async function exportMarkdown(drive, fileId) {
  const res = await withRetry(() => drive.files.export({ fileId, mimeType: "text/markdown" }, { responseType: "text" }));
  return typeof res.data === "string" ? res.data : String(res.data ?? "");
}

function driveMessage(e, saEmail) {
  const s = statusOf(e);
  if (s === 404 || s === 403) return `Google can't open this doc: it is deleted or not shared with ${saEmail}.`;
  if (s === 401) return "Google rejected the service-account credentials.";
  return clip(e?.message || "Google Drive request failed", 200);
}

async function pool(items, limit, fn) {
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (i < items.length) await fn(items[i++]);
    })
  );
}

// ---------- the sync ----------
/**
 * @param {object}  opts
 * @param {boolean} opts.dryRun       report what would change; writes nothing and downloads nothing
 * @param {boolean} opts.force        re-export and re-embed every doc even if it looks unchanged
 * @param {number}  opts.ref          only this HR task number (hrTaskRef)
 * @param {number}  opts.concurrency  parallel Drive/embedding jobs (default 4)
 */
export async function syncHrDocs({ dryRun = false, force = false, ref = null, concurrency = 4, log = console.log } = {}) {
  const HR = registered("HR");
  if (!HR) throw new Error("The HR model isn't registered. Import its model file before calling syncHrDocs (see ai/scripts/syncHrDocs.js).");

  const { drive, auth } = createDrive();
  let saEmail = "the service account";
  try {
    saEmail = (await auth.getCredentials()).client_email || saEmail;
  } catch {
    /* only used in messages */
  }

  const only = ref != null ? { hrTaskRef: ref } : {};
  const tasks = await HR.find(only).select("hrTaskRef title department hrRole product productLink").lean();
  const names = await loadNames(tasks);
  const recs = new Map((await HrDocSync.find(only).lean()).map((r) => [String(r.hrTaskId), r]));

  const stats = { tasks: tasks.length, withDocLink: 0, noDocLink: 0, unsupportedLink: 0, unchanged: 0, created: 0, updated: 0, removed: 0, errors: [], changes: [] };
  const now = new Date();
  const touch = []; // sync records that were checked and found unchanged
  let productP;
  const getProduct = () => (productP ??= ensureProduct());

  const fail = async (task, docId, message) => {
    stats.errors.push({ ref: task.hrTaskRef, title: task.title, message });
    if (dryRun) return;
    await HrDocSync.updateOne(
      { hrTaskId: task._id },
      { $set: { hrTaskRef: task.hrTaskRef, docId, status: "error", error: message, lastCheckedAt: now } },
      { upsert: true }
    );
  };

  const removeRecord = async (rec, why, taskRef = rec.hrTaskRef) => {
    stats.removed++;
    stats.changes.push({ ref: taskRef, action: `remove (${why})` });
    if (dryRun) return;
    if (rec.documentId) await Promise.all([KbChunk.deleteMany({ documentId: rec.documentId }), KbDocument.deleteOne({ _id: rec.documentId })]);
    await HrDocSync.deleteOne({ _id: rec._id });
  };

  const work = [];
  for (const task of tasks) {
    const link = String(task.productLink || "").trim();
    if (!link) {
      stats.noDocLink++;
      const rec = recs.get(String(task._id));
      if (rec) await removeRecord(rec, "doc link cleared", task.hrTaskRef); // link removed: its content must stop being served
      continue;
    }
    const docId = parseDocId(link);
    if (!docId) {
      stats.unsupportedLink++;
      stats.errors.push({ ref: task.hrTaskRef, title: task.title, message: `Product link is not a Google Doc link: ${clip(link, 80)}` });
      continue;
    }
    stats.withDocLink++;
    work.push({ task, docId, link });
  }

  let done = 0;
  await pool(work, concurrency, async ({ task, docId, link }) => {
    try {
      const rec = recs.get(String(task._id));

      let meta;
      try {
        meta = await getMeta(drive, docId);
      } catch (e) {
        return await fail(task, docId, driveMessage(e, saEmail)); // keep the old chunks: a sharing hiccup shouldn't wipe knowledge
      }
      if (meta.trashed) {
        if (rec) await removeRecord(rec, "doc in trash", task.hrTaskRef);
        return;
      }
      if (meta.mimeType !== DOC_MIME) return await fail(task, docId, `Not a Google Doc (type ${meta.mimeType}).`);

      const label = labelFor(task);
      const header = headerFor(task, names, link);
      const headerHash = sha(`${label}\n${header}`);
      const sameDoc = rec && rec.status === "ok" && rec.docId === docId && rec.headerHash === headerHash;

      if (!force && sameDoc && rec.modifiedTime === meta.modifiedTime) {
        stats.unchanged++;
        touch.push(rec._id);
        return;
      }
      if (dryRun) {
        stats.changes.push({ ref: task.hrTaskRef, action: rec ? "update" : "create" });
        rec ? stats.updated++ : stats.created++;
        return;
      }

      let text;
      try {
        text = cleanMarkdown(await exportMarkdown(drive, docId));
      } catch (e) {
        return await fail(task, docId, driveMessage(e, saEmail));
      }
      if (!text) return await fail(task, docId, "The doc has no text.");

      const textHash = sha(text);
      if (!force && sameDoc && rec.textHash === textHash) {
        // Edited (formatting, comments) but the words are the same: nothing to re-embed.
        await HrDocSync.updateOne({ _id: rec._id }, { $set: { modifiedTime: meta.modifiedTime, lastCheckedAt: now, error: null } });
        stats.unchanged++;
        return;
      }

      const product = await getProduct();
      let document = rec?.documentId ? await KbDocument.findById(rec.documentId) : null;
      document ||= await KbDocument.create({
        projectId: product.projectId._id,
        productId: product._id,
        kind: "external",
        filename: label,
        mimeType: DOC_MIME,
        size: text.length,
        status: "processing",
      });
      try {
        const chunkCount = await writeChunks({ document, product, label, text, header });
        await KbDocument.updateOne(
          { _id: document._id },
          { $set: { projectId: product.projectId._id, productId: product._id, filename: label, size: text.length, status: "ready", chunkCount, error: null } }
        );
        await HrDocSync.updateOne(
          { hrTaskId: task._id },
          { $set: { hrTaskRef: task.hrTaskRef, docId, documentId: document._id, modifiedTime: meta.modifiedTime, textHash, headerHash, chunkCount, status: "ok", error: null, lastCheckedAt: now, lastSyncedAt: now } },
          { upsert: true }
        );
        stats.changes.push({ ref: task.hrTaskRef, action: rec ? "update" : "create" });
        rec ? stats.updated++ : stats.created++;
      } catch (e) {
        await KbDocument.updateOne({ _id: document._id }, { $set: { status: "failed", error: e.message } });
        await fail(task, docId, clip(e.message, 200));
      }
    } catch (e) {
      await fail(task, docId, clip(e.message, 200)); // never let one doc stop the run
    } finally {
      done++;
      if (done % 100 === 0) log(`  checked ${done}/${work.length}`);
    }
  });

  // Sync records whose HR task no longer exists.
  if (ref == null) {
    const live = new Set(tasks.map((t) => String(t._id)));
    for (const rec of recs.values()) if (!live.has(String(rec.hrTaskId))) await removeRecord(rec, "HR task deleted");
  }
  if (touch.length && !dryRun) await HrDocSync.updateMany({ _id: { $in: touch } }, { $set: { lastCheckedAt: now } });

  return { ...stats, dryRun, force, seconds: Math.round((Date.now() - now.getTime()) / 1000) };
}

/** Download one HR task's doc and return the cleaned text, without writing anything. For checking the export looks right. */
export async function previewHrDoc(ref) {
  const HR = registered("HR");
  if (!HR) throw new Error("The HR model isn't registered.");
  const task = await HR.findOne({ hrTaskRef: ref }).select("hrTaskRef title productLink").lean();
  if (!task) throw new Error(`No HR task with number ${ref}.`);
  const docId = parseDocId(task.productLink);
  if (!docId) throw new Error(`HR task ${ref} has no recognisable Google Doc link in its product link.`);
  const { drive } = createDrive();
  const meta = await getMeta(drive, docId);
  const raw = await exportMarkdown(drive, docId);
  return { task, docId, meta, rawChars: raw.length, text: cleanMarkdown(raw) };
}