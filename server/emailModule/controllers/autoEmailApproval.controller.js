// ai/controllers/autoEmailApproval.controller.js
import mongoose from "mongoose";
import FollowUpSchedule from "../models/FollowUpSchedule.js";
import PendingAutoEmail from "../models/PendingAutoEmail.js";

import {
  advanceFollowUp,
  describeError,
  loadSignature,
  loadThread,
  recordAutoSend,
  sendAutoEmail,
  stopForMissingThread,
} from "../services/followUp.service.js";

const forbid = (res) => res.status(403).json({ success: false, message: "Not allowed" });
const conflict = (res, message) => res.status(409).json({ success: false, message });
const fail = (res, err) => res.status(500).json({ success: false, message: err.message });

// Drafts are approved by the user who created the automation (not by admins).
const ownSchedules = (req) =>
  FollowUpSchedule.find({ createdBy: req.user.user._id })
    .select("_id createdByName requireApproval status signatureId companyName")
    .lean();

const pendingOf = (schedules) => ({
  status: "pending",
  scheduleId: { $in: schedules.map((s) => s._id) },
});

// Sends the response itself and returns false when the draft is not the caller's to decide.
async function ownsDraft(req, res) {
  const { id } = req.params;
  const draft = mongoose.isValidObjectId(id)
    ? await PendingAutoEmail.findById(id).select("scheduleId").lean()
    : null;
  if (!draft) {
    res.status(404).json({ success: false, message: "Draft not found" });
    return false;
  }

  const schedule = await FollowUpSchedule.findById(draft.scheduleId).select("createdBy").lean();
  if (!schedule || String(schedule.createdBy) !== String(req.user.user._id)) {
    forbid(res);
    return false;
  }
  return true;
}

export async function listPending(req, res) {
  try {
    const schedules = await ownSchedules(req);
    if (!schedules.length) return res.json({ success: true, items: [] });

    const nameBy = new Map(schedules.map((s) => [String(s._id), s.createdByName || ""]));
    const drafts = await PendingAutoEmail.find(pendingOf(schedules))
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    // The signature that is added under each draft when it is sent, so the approver sees the
    // whole email. Looked up once per automation.
    const drafted = new Set(drafts.map((d) => String(d.scheduleId)));
    const signatureBy = new Map(
      await Promise.all(
        schedules
          .filter((s) => s.signatureId && drafted.has(String(s._id)))
          .map(async (s) => [String(s._id), await loadSignature(s)]),
      ),
    );

    res.json({
      success: true,
      items: drafts.map((d) => {
        const sig = signatureBy.get(String(d.scheduleId));
        return {
          ...d,
          createdByName: nameBy.get(String(d.scheduleId)) || "",
          signature: sig ? { name: sig.name, html: sig.html } : null,
        };
      }),
    });
  } catch (err) {
    fail(res, err);
  }
}

// 200 + canApprove:false when there is nothing for this user, so the frontend can just hide the button
export async function pendingCount(req, res) {
  try {
    const schedules = await ownSchedules(req);
    const count = schedules.length ? await PendingAutoEmail.countDocuments(pendingOf(schedules)) : 0;

    // a draft is waiting, or one of their running automations asks for approval
    const canApprove =
      count > 0 ||
      schedules.some((s) => s.requireApproval && ["active", "paused"].includes(s.status));

    res.json({ success: true, canApprove, count });
  } catch (err) {
    fail(res, err);
  }
}

export async function approvePending(req, res) {
  const user = req.user.user;
  let draft = null;

  try {
    if (!(await ownsDraft(req, res))) return;

    // Atomic claim: a double click or two tabs can't send it twice
    draft = await PendingAutoEmail.findOneAndUpdate(
      { _id: req.params.id, status: "pending" },
      { $set: { status: "approved", decidedBy: user._id, decidedByName: user.name, decidedAt: new Date() } },
      { new: true },
    );
    if (!draft) return conflict(res, "Already handled");

    const schedule = await FollowUpSchedule.findById(draft.scheduleId);
    const { messages, gone } = await loadThread(draft.threadId, draft.companyName);

    // The thread was deleted (in Trash, or no longer in Gmail): there is nothing to reply on
    if (gone) {
      await PendingAutoEmail.updateOne({ _id: draft._id }, { $set: { status: "stale" } });
      if (schedule) await stopForMissingThread(schedule, gone);
      return conflict(
        res,
        "This email thread was deleted, so the draft was discarded and its automation stopped.",
      );
    }

    const last = messages[messages.length - 1];

    // The thread moved on since the draft was written: don't send stale text
    if (!schedule || schedule.status !== "active" || !last || last.id !== draft.basedOnMessageId) {
      await PendingAutoEmail.updateOne({ _id: draft._id }, { $set: { status: "stale" } });
      return conflict(res, "Thread changed since this draft was created. Draft discarded.");
    }

    const bodyText = (req.body.body || draft.draftBody).trim();
    const gmailMessageId = await sendAutoEmail({
      schedule,
      kind: draft.kind,
      messages,
      bodyText,
      approved: true,
    });

    await PendingAutoEmail.updateOne(
      { _id: draft._id },
      { $set: { status: "sent", finalBody: bodyText, sentMessageId: gmailMessageId, error: "" } },
    );
    await recordAutoSend(schedule, draft.kind, gmailMessageId);

    res.json({ success: true });
  } catch (err) {
    console.error("approvePending failed:", describeError(err));
    // back to pending so it can be retried
    if (draft) {
      await PendingAutoEmail.updateOne(
        { _id: draft._id },
        { $set: { status: "pending", error: err.message?.slice(0, 300) || "send failed" } },
      ).catch((e) => console.error("approvePending release failed:", e.message));
    }
    fail(res, err);
  }
}

export async function rejectPending(req, res) {
  const user = req.user.user;

  try {
    if (!(await ownsDraft(req, res))) return;

    const draft = await PendingAutoEmail.findOneAndUpdate(
      { _id: req.params.id, status: "pending" },
      { $set: { status: "rejected", decidedBy: user._id, decidedByName: user.name, decidedAt: new Date() } },
      { new: true },
    );
    if (!draft) return conflict(res, "Already handled");

    // A rejected follow-up counts as used, so the sequence still ends. Reply drafts are simply dropped.
    if (draft.kind === "followup") {
      const schedule = await FollowUpSchedule.findById(draft.scheduleId);
      if (schedule?.status === "active") await advanceFollowUp(schedule, { sent: false });
    }
    res.json({ success: true });
  } catch (err) {
    console.error("rejectPending failed:", err);
    fail(res, err);
  }
}
