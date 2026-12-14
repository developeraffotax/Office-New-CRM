// services/threadActivity.service.js
import { TRACKED_FIELDS } from "../utils/constants.js";
import ThreadActivity from "../models/ThreadActivity.js";
import EmailThread from "../models/EmailThread.js";
import userModel from "../../models/userModel.js";

const REF_LABELS = { leadId: "leadRef", ticketId: "ticketRef" };

// Turns stored ids into readable values for the timeline
async function getDisplayValue(field, value) {
  if (field === "userId") {
    if (!value) return "";
    const user = await userModel.findById(value).select("name").lean();
    return user?.name || "";
  }

  const label = REF_LABELS[field];

  if (label) {
    if (!value) return "";
    const doc = await EmailThread.populate({ [field]: value }, { path: field, select: label });
    return String(doc[field]?.[label] ?? value);
  }

  return value;
}

// Field changes (category, user, status, lead, ticket)
export async function logThreadActivity(existingDoc, updateData, updatedBy, metadata = {}) {
  if (!updatedBy || !existingDoc || !updateData) return;

  try {
    const activities = [];

    for (const field in TRACKED_FIELDS) {
      if (updateData[field] === undefined) continue;

      const [oldValue, newValue] = await Promise.all([
        getDisplayValue(field, existingDoc[field]),
        getDisplayValue(field, updateData[field]),
      ]);

      if (JSON.stringify(oldValue) === JSON.stringify(newValue)) continue;

      activities.push({
        threadId: existingDoc._id,
        action: TRACKED_FIELDS[field],
        field,
        oldValue,
        newValue,
        performedBy: updatedBy,
        metadata,
      });
    }

    if (activities.length > 0) {
      await ThreadActivity.insertMany(activities);
    }
  } catch (error) {
    console.error("Thread activity log failed:", error);
  }
}

// One-off events. threadId is the Gmail thread id.
export async function logThreadEvent({ threadId, companyName, action, performedBy, metadata = {} }) {
  if (!threadId || !companyName || !action || !performedBy) return;

  try {
    const thread = await EmailThread.findOne({ threadId, companyName })
      .select("_id")
      .lean();

    if (!thread) {
      console.warn(`Thread activity skipped, no EmailThread for ${threadId} (${action})`);
      return;
    }

    await ThreadActivity.create({
      threadId: thread._id,
      action,
      performedBy,
      metadata,
    });
  } catch (error) {
    console.error("Thread activity log failed:", error);
  }
}