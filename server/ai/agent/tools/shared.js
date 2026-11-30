// ai/agent/tools/shared.js — helpers and model config shared by crm.js and hr.js.
// Nothing in here is a tool. If a model name or name-field is wrong for your app, fix it in CONFIG below (one place).
import mongoose from "mongoose";
import { aiConfig, isAdminRole } from "../../config.js";
import { ToolError } from "../toolkit.js";

export const CONFIG = {
  user: { model: ["Users"], nameField: "name" },
  task: {
    model: ["Tasks"],
    holders: { assignee: ["jobHolder"], lead: ["leadUser"] },
    completedAt: "updatedAt", // approximation, see note 2
    select: "taskRef task status jobHolder leadUser startDate deadline hours estimate_Time createdAt updatedAt",
  },
  job: {
    model: ["Client"], // a Client document carries one job in `job`
    holders: { assignee: ["job.jobHolder"], lead: ["job.leadUser"] },
    select:
      "jobRef clientName companyName status activeClient isActive clientType country fee clientPaidFee totalHours createdAt " +
      "job.jobName job.jobStatus job.jobHolder job.leadUser job.yearEnd job.jobDeadline job.workDeadline job.hours job.fee job.subscription",
  },
  lead: {
    model: ["leads", "lead"], // the lead model's export wasn't in what you sent, so several names are tried
    holders: { assignee: ["jobHolder"], lead: ["leadUser"] },
    select:
      "leadRef companyName clientName jobHolder leadUser department source lead_Source brand stage status value " +
      "followUpDate leadCreatedAt JobDate yearEnd jobDeadline wonAt lostAt createdAt",
  },
  ticket: {
    model: ["tickets", "ticket"],
    holders: { assignee: ["jobHolder"], lead: ["leadUser"] },
    select:
      "ticketRef subject companyName clientName jobHolder leadUser status state isOpen jobStatus jobDate unreadCount sent received " +
      "lastMessageSentBy lastMessageSentTime createdAt",
  },
  // HR tasks. `users` is selected so the tools can count / look up per-person statuses; it is never returned raw.
  hr: {
    model: ["HR"],
    select: "hrTaskRef title department hrRole product category software description productLink docLink position users createdAt updatedAt",
  },
  hrProduct: { model: ["hrProduct"], nameField: "name" },
  hrRole: { model: ["hrRole"], nameField: "roleName" },
  // The departments model wasn't shared. Check its registered model name and display-name field.
  department: { model: ["departments", "department"], nameField: "name" },
};

// ---------- helpers ----------
export const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export const ci = (s) => new RegExp(`^\\s*${esc(String(s).trim())}\\s*$`, "i"); // case-insensitive exact match
export const MAX_ROWS = 25;

export const requireAdmin = (ctx) => {
  if (!isAdminRole(ctx.user.role)) throw new ToolError("Not allowed.");
};

/** Find a registered model by any of several names, ignoring case. */
export function model(key) {
  const names = mongoose.modelNames();
  const wanted = CONFIG[key].model;
  const hit = wanted.map((w) => names.find((n) => n.toLowerCase() === w.toLowerCase())).find(Boolean);
  if (!hit) throw new ToolError(`The ${key} model isn't registered (looked for: ${wanted.join(", ")}). It needs setting in CONFIG.`);
  return mongoose.model(hit);
}

export const and = (...parts) => {
  const list = parts.filter((p) => p && Object.keys(p).length);
  return list.length ? { $and: list } : {};
};

export const range = (field, input) => {
  if (!input.period) return null;
  const [from, to] = resolvePeriod(input);
  return { [field]: { $gte: from, $lt: to } };
};

export const text = (field, value) => (value ? { [field]: { $regex: esc(String(value).trim().slice(0, 80)), $options: "i" } } : null);
export const clip = (v, n = 160) => (typeof v === "string" && v.length > n ? `${v.slice(0, n)}…` : v);
export const tidy = (doc) => JSON.parse(JSON.stringify(doc, (k, v) => (typeof v === "string" ? clip(v) : v))); // plain JSON, long text clipped
export const groupCounts = async (Model, match, field) =>
  (await Model.aggregate([{ $match: match }, { $group: { _id: `$${field}`, n: { $sum: 1 } } }, { $sort: { n: -1 } }, { $limit: 15 }])).map((g) => ({
    value: g._id ?? "(none)",
    count: g.n,
  }));

// "this_month", "last_week", ... → [from, to) computed on the server, in the configured UTC offset.
export function resolvePeriod({ period = "this_month", from, to } = {}, offsetMin = aiConfig.utcOffsetMinutes, now = new Date()) {
  const local = new Date(now.getTime() + offsetMin * 60000);
  const y = local.getUTCFullYear(), m = local.getUTCMonth(), d = local.getUTCDate();
  const dow = (local.getUTCDay() + 6) % 7; // Monday = 0
  const at = (yy, mm, dd) => new Date(Date.UTC(yy, mm, dd) - offsetMin * 60000);
  switch (period) {
    case "today": return [at(y, m, d), at(y, m, d + 1)];
    case "yesterday": return [at(y, m, d - 1), at(y, m, d)];
    case "this_week": return [at(y, m, d - dow), at(y, m, d - dow + 7)];
    case "last_week": return [at(y, m, d - dow - 7), at(y, m, d - dow)];
    case "this_month": return [at(y, m, 1), at(y, m + 1, 1)];
    case "last_month": return [at(y, m - 1, 1), at(y, m, 1)];
    case "custom": {
      const a = new Date(from), b = new Date(to);
      if (isNaN(a) || isNaN(b)) throw new ToolError("custom period needs valid from and to dates (YYYY-MM-DD).");
      const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(String(to));
      return [a, dateOnly ? new Date(b.getTime() + 86400000) : b]; // a date-only "to" includes that whole day
    }
    default: throw new ToolError(`Unknown period "${period}".`);
  }
}

// ---------- shared schema pieces ----------
export const PERIODS = ["today", "yesterday", "this_week", "last_week", "this_month", "last_month", "custom"];
export const P = {
  userId: { type: "string", description: "Person, from find_user. Omit for everyone." },
  period: { type: "string", enum: PERIODS, description: "Optional time window." },
  from: { type: "string", description: "YYYY-MM-DD, only for period=custom." },
  to: { type: "string", description: "YYYY-MM-DD (inclusive), only for period=custom." },
  search: { type: "string", description: "Words to look for in the title / name." },
  limit: { type: "integer", minimum: 1, maximum: MAX_ROWS, description: `Default 15, max ${MAX_ROWS}.` },
};
P.as = {
  type: "string",
  enum: ["assignee", "lead", "either"],
  description: "How the person relates to the items: assignee (the job holder, default), lead (the team lead / person leading it) or either. Only use lead when asked about things someone leads.",
};
export const obj = (properties, required) => ({ type: "object", properties, ...(required ? { required } : {}) });
