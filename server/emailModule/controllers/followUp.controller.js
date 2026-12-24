// controllers/followUp.controller.js
import mongoose from "mongoose";
import EmailThread from "../models/EmailThread.js";
import FollowUpSchedule from "../models/FollowUpSchedule.js";
import PendingAutoEmail from "../models/PendingAutoEmail.js";
import AiProject from "../../aiModule/models/aiProject.js";
import Signature from "../../models/signatureModel.js";
import { computeFirstRun, computeRetimedRun, isValidZone } from "../utils/followUpTime.js";
import { getAutomationAccess } from "../utils/automationAccess.js";
import { canUseSignature, getSignatureAccess } from "../../utils/signatureAccess.js";
import { logThreadEvent } from "../services/threadActivity.service.js";
import { loadSignature, supersedePending } from "../services/followUp.service.js";
import { escapeRegex } from "../../utils/escapeRegex.js";

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const LIVE = ["active", "paused"]; // a thread's automation is "running" in these states
const TIMING_FIELDS = ["frequencyDays", "startDate", "sendTime", "timezone"];

const bad = (res, message) => res.status(400).json({ success: false, message });
const forbidden = (res, message) => res.status(403).json({ success: false, message });
const conflict = (res, message) => res.status(409).json({ success: false, message });
const fail = (res, err) => res.status(500).json({ success: false, message: err.message });

const isLive = (s) => !!s && LIVE.includes(s.status);
const isOwner = (req, s) => !!s?.createdBy && String(s.createdBy) === String(req.user.user._id);
const ownerOnly = (s) =>
  `Only ${s.createdByName || "its creator"} or an admin can change this automation`;

const editedBy = (req) => ({
  lastEditedBy: req.user.user._id,
  lastEditedByName: req.user.user.name,
  lastEditedAt: new Date(),
});

// What the thread timeline shows next to "started / updated email automation"
const settingsOf = (s) => ({
  autoReply: s.autoReply,
  autoFollowUp: s.autoFollowUp,
  requireApproval: s.requireApproval,
  frequencyDays: s.frequencyDays,
  maxFollowUps: s.maxFollowUps,
  createdByName: s.createdByName || "",
});

// from: the states the action is allowed in
const STATUS_ACTIONS = {
  pause: { from: ["active"], activity: "automation_paused" },
  resume: { from: ["paused"], activity: "automation_resumed" },
  cancel: { from: LIVE, activity: "automation_stopped" },
};

// When the next follow-up of a running automation is due. null = the clock is stopped.
async function dueDate(s, thread) {
  const sentCount = s.sentCount || 0;
  if (!s.autoFollowUp || sentCount >= s.maxFollowUps) return null;
  if (thread?.lastMessageBy !== "me") return null; // starts after our next message

  // a follow-up draft is waiting for its creator; their decision restarts the clock
  const waiting = await PendingAutoEmail.exists({
    scheduleId: s._id,
    kind: "followup",
    status: "pending",
  });
  if (waiting) return null;

  return computeRetimedRun(s, { anchor: thread.lastMessageAt, isFirst: sentCount === 0 });
}

export async function upsertFollowUp(req, res) {
  try {
    const me = req.user.user;
    const {
      autoReply = false,
      autoFollowUp = false,
      requireApproval = true,
      frequencyDays = 5,
      maxFollowUps = 3,
      startDate = "",
      sendTime = "09:00",
      timezone = "UTC",
      customInstructions = "",
      projectId = null,
    } = req.body;
    const companyName = String(req.body.companyName || "");
    const threadId = String(req.body.threadId || "");

    if (!companyName || !threadId) return bad(res, "companyName and threadId are required");
    if (!autoReply && !autoFollowUp) return bad(res, "Pick at least one: auto-reply or follow-up");

    const cfg = {
      frequencyDays: Number(frequencyDays),
      maxFollowUps: Number(maxFollowUps),
      startDate: startDate || "",
      sendTime,
      timezone,
    };

    if (autoFollowUp) {
      if (!Number.isInteger(cfg.frequencyDays) || cfg.frequencyDays < 1 || cfg.frequencyDays > 60)
        return bad(res, "frequencyDays must be 1-60");
      if (!Number.isInteger(cfg.maxFollowUps) || cfg.maxFollowUps < 1 || cfg.maxFollowUps > 10)
        return bad(res, "maxFollowUps must be 1-10");
      if (!TIME_RE.test(sendTime)) return bad(res, "sendTime must be HH:mm");
      if (!isValidZone(timezone)) return bad(res, "Invalid timezone");
      if (cfg.startDate && !DATE_RE.test(cfg.startDate)) return bad(res, "startDate must be YYYY-MM-DD");
    }

    const cleanProjectId = projectId || null;
    if (cleanProjectId) {
      if (!mongoose.isValidObjectId(cleanProjectId)) return bad(res, "Invalid project");

      const project = await AiProject.findById(cleanProjectId).select("companyName").lean();
      if (!project) return bad(res, "Project not found");
      // stops an Affotax project's knowledge/signature from being used on Outsource emails
      if ((project.companyName || "").toLowerCase() !== companyName.toLowerCase()) {
        return bad(res, "Project belongs to a different company");
      }
    }

    // Optional signature from the signatures module. A request that does not mention it at all
    // (a browser tab opened before this option existed) leaves a running automation's choice alone.
    const signatureGiven = req.body.signatureId !== undefined;
    const cleanSignatureId = req.body.signatureId || null;
    let signature = null;
    if (cleanSignatureId) {
      if (!mongoose.isValidObjectId(cleanSignatureId)) return bad(res, "Invalid signature");

      signature = await Signature.findById(cleanSignatureId).select("company assignedUsers").lean();
      if (!signature) return bad(res, "Signature not found");
      if (signature.company !== companyName.toLowerCase()) {
        return bad(res, "Signature belongs to a different company");
      }
    }

    const thread = await EmailThread.findOne({ companyName, threadId })
      .select("_id lastMessageBy lastMessageAt")
      .lean();
    if (!thread) return res.status(404).json({ success: false, message: "Thread not found" });

    // A thread has ONE automation (unique index on companyName + threadId).
    // While it runs, only its creator or an admin can change it. Once it has ended, anyone
    // allowed to use automation can start it again, and becomes its creator.
    const existing = await FollowUpSchedule.findOne({ companyName, threadId })
      .select("-history")
      .lean();
    const live = isLive(existing);

    if (!(live && isOwner(req, existing))) {
      const access = await getAutomationAccess(req);
      if (live && !access.isAdmin) return forbidden(res, ownerOnly(existing));
      if (!live && !access.canUse)
        return forbidden(res, "You don't have permission to set up email automation");
    }

    // A signature can be picked only by a user it is assigned to (an admin can pick any).
    // The choice a running automation already has is left alone, so its other settings can
    // still be edited after the signature was unassigned from its creator.
    const keepsSignature =
      live && String(existing.signatureId || "") === String(cleanSignatureId || "");
    if (signature && !keepsSignature) {
      if (!canUseSignature(signature, await getSignatureAccess(req))) {
        return forbidden(res, "This signature is not assigned to you");
      }
    }

    const set = {
      emailThreadId: thread._id,
      stopReason: "",
      failCount: 0,
      lastError: "",
      autoReply: !!autoReply,
      autoFollowUp: !!autoFollowUp,
      requireApproval: !!requireApproval,
      ...(autoFollowUp ? cfg : {}),
      customInstructions: String(customInstructions).slice(0, 800),
      projectId: cleanProjectId,
      ...editedBy(req),
    };
    if (signatureGiven || !live) set.signatureId = cleanSignatureId;

    if (!live) {
      // First start, or started again after it stopped / completed / failed
      Object.assign(set, {
        status: "active",
        sentCount: 0,
        replyCount: 0,
        enabledAt: new Date(),
        createdBy: me._id,
        createdByName: me.name,
        nextRunAt: null,
      });

      // The follow-up clock only runs while WE sent the last message.
      // If the client wrote last, it starts after our next reply (restartFollowUpTimer).
      if (autoFollowUp && thread.lastMessageBy === "me") {
        set.nextRunAt = computeFirstRun(cfg);
        if (set.nextRunAt <= new Date()) return bad(res, "Start date/time is in the past");
      }
    } else {
      // Edit of a running automation: progress, creator and paused/active state are kept
      const sentCount = existing.sentCount || 0;
      if (autoFollowUp && cfg.maxFollowUps < sentCount) {
        return bad(
          res,
          `${sentCount} follow-ups were already sent, so the maximum can't be lower than ${sentCount}`,
        );
      }

      // An edit must not restart the clock. With unchanged timing nextRunAt is not written at
      // all; otherwise it is re-timed from our last message instead of from "now".
      const sameTiming =
        existing.autoFollowUp &&
        autoFollowUp &&
        TIMING_FIELDS.every((k) => String(existing[k] ?? "") === String(cfg[k] ?? ""));
      const clockRunsOn = sameTiming && existing.nextRunAt && sentCount < cfg.maxFollowUps;
      if (!clockRunsOn) set.nextRunAt = await dueDate({ ...existing, ...set }, thread);

      // "Only emails received after you save" applies when auto-reply is switched on, not on every edit
      if (autoReply && !existing.autoReply) set.enabledAt = new Date();

      // nothing left for it to do
      if (autoFollowUp && !autoReply && sentCount >= cfg.maxFollowUps) {
        set.status = "completed";
        set.stopReason = "max_reached";
      }

      if (!existing.createdBy) {
        set.createdBy = me._id;
        set.createdByName = me.name;
      }
    }

    let schedule;
    try {
      schedule = existing
        ? // only if nobody stopped, restarted or re-assigned it since we read it
          await FollowUpSchedule.findOneAndUpdate(
            { _id: existing._id, status: existing.status },
            { $set: set },
            { new: true },
          )
        : await FollowUpSchedule.create({ companyName, threadId, ...set });
    } catch (err) {
      if (err.code !== 11000) throw err;
      schedule = null; // someone else started one for this thread a moment ago
    }
    if (!schedule) {
      return conflict(res, "This automation was just changed by someone else. Reopen it and try again.");
    }

    await logThreadEvent({
      threadId,
      companyName,
      action: live ? "automation_updated" : "automation_created",
      performedBy: me._id,
      metadata: settingsOf(schedule),
    });

    res.json({ success: true, schedule });
  } catch (err) {
    fail(res, err);
  }
}

export async function getFollowUp(req, res) {
  try {
    const companyName = String(req.query.companyName || "");
    const threadId = String(req.query.threadId || "");
    const schedule = await FollowUpSchedule.findOne({ companyName, threadId }).lean();

    let pending = 0;
    let project = null;
    let signature = null;
    if (schedule) {
      pending = await PendingAutoEmail.countDocuments({ scheduleId: schedule._id, status: "pending" });
      if (schedule.projectId) {
        project = await AiProject.findById(schedule.projectId).select("name companyName").lean();
      }
      const sig = await loadSignature(schedule);
      if (sig) signature = { _id: sig._id, name: sig.name };
    }

    res.json({
      success: true,
      schedule,
      pending,
      project,
      projectMissing: !!schedule?.projectId && !project, // linked project was deleted
      signature,
      signatureMissing: !!schedule?.signatureId && !signature, // deleted, or moved to the other company
    });
  } catch (err) {
    fail(res, err);
  }
}

export async function setFollowUpStatus(req, res) {
  try {
    const companyName = String(req.body.companyName || "");
    const threadId = String(req.body.threadId || "");
    const action = STATUS_ACTIONS[req.body.action] ? req.body.action : ""; // "pause" | "resume" | "cancel"
    if (!action) return bad(res, "Invalid action");

    const s = await FollowUpSchedule.findOne({ companyName, threadId });
    if (!s) return res.status(404).json({ success: false, message: "Not found" });

    if (!isOwner(req, s) && !(await getAutomationAccess(req)).isAdmin) {
      return forbidden(res, ownerOnly(s));
    }
    if (!STATUS_ACTIONS[action].from.includes(s.status)) {
      return conflict(res, `This automation is ${s.status}. Reopen it to see its current state.`);
    }

    if (action === "pause") {
      s.status = "paused";
    } else if (action === "resume") {
      const thread = await EmailThread.findOne({ companyName, threadId })
        .select("lastMessageBy lastMessageAt")
        .lean();
      s.status = "active";
      s.nextRunAt = await dueDate(s, thread); // counted from our last message, at the set send time
    } else {
      s.status = "stopped";
      s.stopReason = "cancelled";
      s.nextRunAt = null;
      await supersedePending(s._id); // drafts still waiting for approval can no longer be sent
    }

    Object.assign(s, editedBy(req));
    await s.save();

    await logThreadEvent({
      threadId,
      companyName,
      action: STATUS_ACTIONS[action].activity,
      performedBy: req.user.user._id,
      metadata: { createdByName: s.createdByName || "" },
    });

    res.json({ success: true, schedule: s });
  } catch (err) {
    fail(res, err);
  }
}

/* ---------------- admin: every automation in one list ---------------- */

const STATUS_FILTERS = {
  live: { status: { $in: LIVE } },
  active: { status: "active" },
  paused: { status: "paused" },
  failed: { status: "failed" },
  ended: { status: { $in: ["stopped", "completed"] } },
  all: {},
};

export async function listFollowUps(req, res) {
  try {
    if (!(await getAutomationAccess(req)).isAdmin) return forbidden(res, "Admins only");

    const status = String(req.query.status || "live");
    const companyName = String(req.query.companyName || "");
    const createdBy = String(req.query.createdBy || "");
    const search = String(req.query.search || "").trim().slice(0, 100);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 25));

    const base = {};
    if (companyName) base.companyName = companyName;
    if (mongoose.isValidObjectId(createdBy)) base.createdBy = createdBy;

    if (search) {
      const rx = new RegExp(escapeRegex(search), "i");
      // only threads that have an automation are searched, never the whole mailbox
      const threadIds = await FollowUpSchedule.distinct("emailThreadId", base);
      const hits = await EmailThread.find({
        _id: { $in: threadIds },
        $or: [{ subject: rx }, { "participants.email": rx }, { "participants.name": rx }],
      })
        .select("_id")
        .lean();
      base.$or = [{ emailThreadId: { $in: hits.map((t) => t._id) } }, { createdByName: rx }];
    }

    const [statuses, pendingRows, creators, companies] = await Promise.all([
      FollowUpSchedule.find(base).select("status").lean(), // feeds the number on every tab
      PendingAutoEmail.aggregate([
        { $match: { status: "pending" } },
        { $group: { _id: "$scheduleId", n: { $sum: 1 } } },
      ]),
      FollowUpSchedule.aggregate([
        { $group: { _id: "$createdBy", name: { $last: "$createdByName" } } },
        { $sort: { name: 1 } },
      ]),
      FollowUpSchedule.distinct("companyName"),
    ]);

    const pendingBy = new Map(pendingRows.map((r) => [String(r._id), r.n]));
    const awaiting = (s) => s.status === "active" && pendingBy.has(String(s._id));

    const counts = { live: 0, active: 0, paused: 0, approval: 0, failed: 0, ended: 0, all: statuses.length };
    for (const s of statuses) {
      if (LIVE.includes(s.status)) counts.live++;
      if (s.status === "active") counts.active++;
      if (s.status === "paused") counts.paused++;
      if (s.status === "failed") counts.failed++;
      if (s.status === "stopped" || s.status === "completed") counts.ended++;
      if (awaiting(s)) counts.approval++;
    }

    const tab = status === "approval" || STATUS_FILTERS[status] ? status : "live";
    const filter =
      tab === "approval"
        ? { ...base, _id: { $in: statuses.filter(awaiting).map((s) => s._id) } }
        : { ...base, ...STATUS_FILTERS[tab] };

    const total = counts[tab];
    const pages = Math.max(1, Math.ceil(total / limit));
    const page = Math.min(pages, Math.max(1, parseInt(req.query.page, 10) || 1));

    const rows = await FollowUpSchedule.find(filter)
      .select("-history -customInstructions")
      .sort({ updatedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate("emailThreadId", "subject ref participants lastMessageBy lastMessageAt")
      .lean();

    const items = rows.map(({ emailThreadId: t, ...s }) => ({
      ...s,
      pending: pendingBy.get(String(s._id)) || 0,
      thread: t
        ? {
            _id: t._id,
            subject: t.subject || "",
            ref: t.ref,
            lastMessageBy: t.lastMessageBy,
            lastMessageAt: t.lastMessageAt,
            participants: (t.participants || []).slice(0, 4),
          }
        : null,
    }));

    res.json({
      success: true,
      items,
      total,
      page,
      pages,
      limit,
      status: tab,
      counts,
      creators: creators.filter((c) => c._id).map((c) => ({ _id: c._id, name: c.name || "Unknown" })),
      companies: companies.filter(Boolean).sort(),
    });
  } catch (err) {
    fail(res, err);
  }
}
