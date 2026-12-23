// ai/services/followUp.service.js
import FollowUpSchedule from "../models/FollowUpSchedule.js";
import PendingAutoEmail from "../models/PendingAutoEmail.js";
import { sendThreadEmail } from "./sendThreadEmail.service.js";
import { followUpQueue } from "../jobs/queues/followUp.queue.js";
import { computeNextRun } from "../utils/followUpTime.js";
import { getSocketEmitter } from "../../utils/getSocketEmitter.js";
import { logThreadEvent } from "./threadActivity.service.js";
import { fetchThreadMessages } from "../../aiModule/utils/utils.js";
import Signature from "../../models/signatureModel.js";

// Name shown on messages and thread activity for anything the automation sends
export const AI_SENDER = "Affotax-AI";

// Text for the log. Never print a Google API error object itself: it carries the whole
// request, including the mailbox's "Authorization: Bearer ..." access token.
export const describeError = (err) => {
  const status = err?.response?.status || err?.status;
  return `${status ? `[${status}] ` : ""}${err?.stack || err?.message || err}`;
};

/* ---------------- helpers ---------------- */

const escapeHtml = (s = "") =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const toHtml = (text) => escapeHtml(text).replace(/\n/g, "<br>");

const headerValue = (headers = [], name) =>
  headers.find((h) => h.name?.toLowerCase() === name)?.value || "";

// Never auto-reply to bots, bounces, mailing lists or other auto-responders (prevents mail loops)
export function isAutomatedSender(fromEmail = "", headers = []) {
  const autoSubmitted = headerValue(headers, "auto-submitted").toLowerCase();
  const precedence = headerValue(headers, "precedence").toLowerCase();
  return Boolean(
    /no-?reply|donotreply|mailer-daemon|postmaster/i.test(fromEmail) ||
      (autoSubmitted && autoSubmitted !== "no") ||
      ["bulk", "list", "junk", "auto_reply"].includes(precedence) ||
      headerValue(headers, "list-id") ||
      headerValue(headers, "x-autoreply") ||
      headerValue(headers, "x-autorespond"),
  );
}

export const supersedePending = (scheduleId) =>
  PendingAutoEmail.updateMany({ scheduleId, status: "pending" }, { $set: { status: "stale" } });

/* ---------------- signature (signatures module) ---------------- */

// The signature picked for this automation, or null: none picked, deleted since, or it belongs
// to the other company. Without one the AI writes its own sign-off, as it always did.
export async function loadSignature(schedule) {
  if (!schedule?.signatureId) return null;
  const sig = await Signature.findById(schedule.signatureId).select("name html company").lean();
  const company = String(schedule.companyName || "").toLowerCase();
  return sig?.html && sig.company === company ? sig : null;
}

// The signature as plain text. The AI is shown this so it does not write a second sign-off.
export const signatureText = (sig) =>
  String(sig?.html || "")
    .replace(/<(br|\/p|\/div|\/tr|\/li|\/h[1-6])\b[^>]*>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim()
    .slice(0, 600);

// Same join the reply editor uses when a signature is selected there
export const withSignature = (body, sig) => (sig?.html ? `${body}<br/><br/>${sig.html}` : body);

/* ---------------- the thread in Gmail ---------------- */

const isNotFound = (err) => Number(err?.code) === 404 || err?.response?.status === 404;

// Gmail's copy of the thread. `gone` is set when there is nothing left to write on: the thread
// was deleted for good (Gmail answers 404) or sits in Trash, which is where deleting it in the
// CRM puts it. Any other Gmail error is thrown, so the caller retries.
export async function loadThread(threadId, companyName) {
  let messages;
  try {
    messages = await fetchThreadMessages(threadId, companyName);
  } catch (err) {
    if (!isNotFound(err)) throw err;
    return { messages: [], gone: "thread_not_found" };
  }

  if (!messages.length) return { messages, gone: "thread_not_found" };
  if (messages.every((m) => m.labelIds?.includes("TRASH"))) {
    return { messages, gone: "thread_deleted" };
  }
  return { messages, gone: "" };
}

// Ends the automation of a thread that no longer exists, and drops its drafts: they can't be sent.
export async function stopForMissingThread(schedule, stopReason) {
  await FollowUpSchedule.updateOne(
    { _id: schedule._id, status: { $in: ["active", "paused"] } },
    { $set: { status: "stopped", stopReason, nextRunAt: null, lastError: "" } },
  );
  await supersedePending(schedule._id);
}

/* ---------------- called from the reply controller ---------------- */

// Our side just sent something (manual or automatic): re-arm the follow-up clock.
// Never throws, so it can't fail the request that called it.
export async function restartFollowUpTimer({ companyName, threadId }) {
  try {
    const s = await FollowUpSchedule.findOne({ companyName, threadId, status: "active" }).lean();
    if (!s) return;

    await supersedePending(s._id); // a human reply makes any waiting draft obsolete

    if (s.autoFollowUp && s.sentCount < s.maxFollowUps) {
      await FollowUpSchedule.updateOne({ _id: s._id }, { $set: { nextRunAt: computeNextRun(s) } });
    }
  } catch (err) {
    console.error("restartFollowUpTimer failed:", err);
  }
}

/* ---------------- called from persistThread ---------------- */

// A new client email arrived. Claims it atomically (once per message), resets the follow-up
// clock, and enqueues the auto-reply. Never throws.
export async function handleInboundMessage({ companyName, threadId, messageId, messageDate, fromEmail, headers }) {
  try {
    const s = await FollowUpSchedule.findOneAndUpdate(
      {
        companyName,
        threadId,
        status: "active",
        lastInboundMessageId: { $ne: messageId },
        enabledAt: { $lt: messageDate }, // ignore mail that predates the automation
      },
      { $set: { lastInboundMessageId: messageId, nextRunAt: null, sentCount: 0 } },
      { new: true },
    );
    if (!s) return;

    await supersedePending(s._id);

    if (!s.autoReply || s.replyCount >= s.maxAutoReplies) return;
    if (isAutomatedSender(fromEmail, headers)) return;

    await followUpQueue.add(
      "reply",
      { scheduleId: String(s._id), messageId },
      {
        jobId: `reply-${s._id}-${messageId}`,
        attempts: 3,
        backoff: { type: "exponential", delay: 30_000 },
        removeOnComplete: true,
        removeOnFail: true,
      },
    );
  } catch (err) {
    console.error("handleInboundMessage failed:", err);
  }
}


// "Name <a@x.com>, b@x.com" (or an array) -> ["a@x.com", "b@x.com"]
// Matches addresses rather than splitting on commas, so names like "Doe, John" <j@x.com> survive.
const toAddressList = (value) => {
  const text = Array.isArray(value) ? value.join(",") : String(value || "");
  const emails = text.match(/[^\s<>,;"']+@[^\s<>,;"']+/g) || [];
  return [...new Set(emails.map((e) => e.toLowerCase()))];
};


/* ---------------- sending (worker + approval controller) ---------------- */

// `approved` = a person approved this draft first (otherwise it went out on its own).
// `signature`: pass the one already loaded (or null); left out, it is looked up here.
export async function sendAutoEmail({ schedule, kind, messages, bodyText, approved = false, signature }) {
  const last = messages[messages.length - 1];
  const subject = /^re:/i.test(last.subject) ? last.subject : `Re: ${last.subject}`;

  // reply: the client wrote last; follow-up: we did
  const to = toAddressList(kind === "reply" ? last.from : last.to);
  if (!to.length) throw new Error("No recipient address found on the last message");
  const cc = kind === "followup" ? toAddressList(last.cc) : [];
  const sig = signature === undefined ? await loadSignature(schedule) : signature;

  const { gmailMessageId } = await sendThreadEmail({
    companyName: schedule.companyName,
    threadId: schedule.threadId,
    to,
    cc: cc.length ? cc : undefined,
    html: withSignature(bodyText, sig),
    quotedHtml: "",
    headers: {
      Subject: subject,
      "In-Reply-To": last.messageId,
      References: [last.references, last.messageId].filter(Boolean).join(" "),
    },
    attachments: [],
    // shown as "Sent by Affotax-AI (creator) • CRM-AutoFollowUp"
    userName: AI_SENDER,
    onBehalfOf: schedule.createdByName || "",
    sentFrom: kind === "reply" ? "CRM-AutoReply" : "CRM-AutoFollowUp",
  });

  // Thread timeline entry, shown as "Affotax-AI (creator)". Never throws.
  await logThreadEvent({
    threadId: schedule.threadId,
    companyName: schedule.companyName,
    action: kind === "reply" ? "auto_reply_sent" : "auto_followup_sent",
    performedBy: schedule.createdBy,
    metadata: {
      byAi: true,
      aiName: AI_SENDER,
      createdByName: schedule.createdByName || "",
      to,
      gmailMessageId,
      approved,
      ...(kind === "followup" ? { followUpNumber: schedule.sentCount + 1 } : {}),
    },
  });

  return gmailMessageId;
}

// Counts a follow-up (sent, or rejected by its creator) and schedules the next one.
export async function advanceFollowUp(schedule, { sent, gmailMessageId = "" }) {
  const n = schedule.sentCount + 1;
  const done = n >= schedule.maxFollowUps;
  const set = {
    sentCount: n,
    lastRunAt: new Date(),
    failCount: 0,
    lastError: "",
    nextRunAt: done ? null : computeNextRun(schedule),
  };
  // follow-up only schedules are finished; with auto-reply on they keep listening for the client
  if (done && !schedule.autoReply) {
    set.status = "completed";
    set.stopReason = "max_reached";
  }
  await FollowUpSchedule.updateOne(
    { _id: schedule._id },
    {
      $set: set,
      ...(sent ? { $push: { history: { kind: "followup", sentAt: new Date(), gmailMessageId } } } : {}),
    },
  );
}

export async function recordAutoSend(schedule, kind, gmailMessageId) {
  if (kind === "followup") return advanceFollowUp(schedule, { sent: true, gmailMessageId });

  await FollowUpSchedule.updateOne(
    { _id: schedule._id },
    {
      $inc: { replyCount: 1 },
      $set: { lastError: "" },
      $push: { history: { kind: "reply", sentAt: new Date(), gmailMessageId } },
    },
  );
  await restartFollowUpTimer({ companyName: schedule.companyName, threadId: schedule.threadId });
}

/* ---------------- approval ---------------- */

export async function createPendingDraft({ schedule, kind, messages, bodyText, followUpNumber = 0 }) {
  const last = messages[messages.length - 1];
  try {
    const draft = await PendingAutoEmail.create({
      scheduleId: schedule._id,
      companyName: schedule.companyName,
      threadId: schedule.threadId,
      subject: last.subject,
      kind,
      followUpNumber,
      to: kind === "reply" ? last.from : last.to,
      draftBody: bodyText,
      basedOnMessageId: last.id,
    });

    try {
      const io = await getSocketEmitter();
      io.emit("autoemail:pending", {
        id: String(draft._id),
        kind,
        subject: draft.subject,
        companyName: draft.companyName,
      });
    } catch (err) {
      console.error("approval notify failed:", err.message);
    }
    return draft;
  } catch (err) {
    if (err.code === 11000) return null; // same draft already exists
    throw err;
  }
}