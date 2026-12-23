// What users do to subscriptions. It is kept in the shared ActivityLog
// collection (entityType "Subscription", entityId = the subscription's id), so
// nothing is stored on the subscription itself.
import mongoose from "mongoose";
import ActivityLog from "../../models/activityLogModel.js";
import labelModel from "../../models/labelModel.js";
import subscriptionModel from "../../models/subscriptionModel.js";
import subscriptionTypeModel from "../../models/subscriptionTypeModel.js";
import userModel from "../../models/userModel.js";
import { recordActivity } from "./activityLogService.js";

export const SUBSCRIPTION_ENTITY = "Subscription";

const DAY_MS = 24 * 60 * 60 * 1000;

// Every field whose changes are logged: where it sits on the subscription and
// the name the app shows for it.
//   kind "date"    compared and shown as a date
//   kind "secret"  logged as changed, its values are never stored
//   kind "list"    a list of names
//   adminOnly      its values are sent to admins only, like the popup's Email
export const SUBSCRIPTION_FIELDS = {
  clientName: { label: "Client Name" },
  companyName: { label: "Company Name" },
  regNumber: { label: "Reg Number" },
  email: { label: "Email", adminOnly: true },
  clientType: { label: "Client Type" },
  partner: { label: "Partner" },
  country: { label: "Country" },
  totalHours: { label: "Client Hours" },
  fee: { label: "Client Fee" },
  currentDate: { label: "Date", kind: "date" },
  source: { label: "Source" },
  subscription: { label: "Subscription" },
  status: { label: "Job Status" },
  note: { label: "Note" },
  paymentDate: { label: "Payment Date", kind: "date" },
  completedAt: { label: "Completed At", kind: "date" },
  "job.jobName": { label: "Departments" },
  "job.billingStart": { label: "Billing Start", kind: "date" },
  "job.billingEnd": { label: "Billing End", kind: "date" },
  "job.deadline": { label: "Deadline", kind: "date" },
  "job.hours": { label: "Hours" },
  "job.fee": { label: "Fee" },
  "job.jobHolder": { label: "Assign" },
  "job.lead": { label: "Owner" },
  ctLogin: { label: "CT Login" },
  ctPassword: { label: "CT Password", kind: "secret" },
  pyeLogin: { label: "PYE Login" },
  pyePassword: { label: "PYE Password", kind: "secret" },
  trLogin: { label: "TR Login" },
  trPassword: { label: "TR Password", kind: "secret" },
  vatLogin: { label: "VAT Login" },
  vatPassword: { label: "VAT Password", kind: "secret" },
  authCode: { label: "Authentication Code", kind: "secret" },
  utr: { label: "UTR" },
};

// Logged with names in place of ids, so they are not compared as plain values.
const NAMED_FIELDS = {
  subscriptionTypes: { label: "Types", kind: "list" },
  data: { label: "POC" },
  progressStatus: { label: "Progress" },
};

const PROGRESS_NAMES = {
  pending: "Pending",
  in_progress: "In-Progress",
  completed: "Completed",
};

const fieldInfo = (field) => SUBSCRIPTION_FIELDS[field] || NAMED_FIELDS[field];

const actorId = (req) => req?.user?.user?._id || req?.user?.id;

const plain = (doc) =>
  doc && typeof doc.toObject === "function" ? doc.toObject() : doc;

const read = (doc, path) =>
  path
    .split(".")
    .reduce(
      (value, key) =>
        value === null || value === undefined ? undefined : value[key],
      doc
    );

const isBlank = (value) =>
  value === undefined || value === null || value === "";

const idOf = (value) => (isBlank(value) ? "" : String(value._id ?? value));

const idList = (value) => (Array.isArray(value) ? value : []).map(idOf);

const sameDate = (from, to, lenient) => {
  const a = new Date(from).getTime();
  const b = new Date(to).getTime();

  if (Number.isNaN(a) || Number.isNaN(b)) return String(from) === String(to);
  if (a === b) return true;

  // The edit form sends every date back as a plain day. A date that was stored
  // with a time of day comes back as that day's midnight: under a day apart,
  // and not a change the user made.
  return lenient && a % DAY_MS !== 0 && Math.abs(a - b) < DAY_MS;
};

// The logged fields that differ between two versions of a subscription.
export const diffSubscription = (
  before,
  after,
  { paths = Object.keys(SUBSCRIPTION_FIELDS), lenientDates = false } = {}
) => {
  const changes = [];

  for (const path of paths) {
    const info = SUBSCRIPTION_FIELDS[path];
    if (!info) continue;

    const from = read(before, path);
    const to = read(after, path);

    if (isBlank(from) && isBlank(to)) continue;

    if (!isBlank(from) && !isBlank(to)) {
      const same =
        info.kind === "date"
          ? sameDate(from, to, lenientDates)
          : String(from) === String(to);
      if (same) continue;
    }

    changes.push(
      info.kind === "secret"
        ? { field: path, from: null, to: null }
        : {
            field: path,
            from: isBlank(from) ? null : from,
            to: isBlank(to) ? null : to,
          }
    );
  }

  return changes;
};

// id -> name, for the ids that still exist
const namesOf = async (model, ids) => {
  const wanted = [...new Set(ids.map(idOf).filter(Boolean))];
  if (wanted.length === 0) return new Map();

  const docs = await model
    .find({ _id: { $in: wanted } })
    .select("name")
    .lean();

  return new Map(docs.map((doc) => [String(doc._id), doc.name]));
};

const typesChange = async (before, after) => {
  const from = idList(before.subscriptionTypes);
  const to = idList(after.subscriptionTypes);

  if (from.length === to.length && from.every((id) => to.includes(id))) {
    return null;
  }

  const names = await namesOf(subscriptionTypeModel, [...from, ...to]);
  const list = (ids) =>
    ids
      .map((id) => names.get(id) || "Deleted type")
      .sort((a, b) => a.localeCompare(b));

  return { field: "subscriptionTypes", from: list(from), to: list(to) };
};

const labelChange = (before, after, names) => {
  const from = idOf(before.data);
  const to = idOf(after.data);
  if (from === to) return null;

  return {
    field: "data",
    from: names.get(from) || null,
    to: names.get(to) || null,
  };
};

const describe = (changes) =>
  `updated ${changes
    .map((change) => fieldInfo(change.field)?.label || change.field)
    .join(", ")}`;

// Kept on every entry, so the feed can name a subscription that was deleted.
const snapshot = (subscription) => ({
  clientName: subscription?.clientName,
  companyName: subscription?.companyName,
});

const failed = (error) => {
  // Logging must never break the change it describes.
  console.log("Failed to record subscription activity:", error);
  return null;
};

// The subscriptions as they are right now, to compare with later. An id that
// cannot be read is left out; this never throws.
export const snapshotSubscriptions = async (ids) => {
  try {
    return await subscriptionModel.find({ _id: { $in: ids } }).lean();
  } catch (error) {
    failed(error);
    return [];
  }
};

// Whether one type of a subscription is among its completed types.
export const hasCompletedType = (subscription, typeId) =>
  idList(subscription?.completedTypes).includes(String(typeId));

// One entry on one subscription.
export const logSubscriptionActivity = async (
  req,
  subscription,
  { action, message, changes = [], meta = {} }
) => {
  if (!subscription?._id) return null;

  return recordActivity({
    entityType: SUBSCRIPTION_ENTITY,
    entityId: subscription._id,
    action,
    performedBy: actorId(req),
    changes,
    message,
    meta: { ...snapshot(subscription), ...meta },
  });
};

// Logs what an edit changed. Nothing is logged when nothing changed.
//   paths         the fields the edit could touch (default: all of them)
//   lenientDates  the edit came from the form, see sameDate
//   withTypes     also compare the subscription's types
//   withLabel     also compare the POC label
export const logSubscriptionUpdate = async (
  req,
  beforeDoc,
  afterDoc,
  { paths, lenientDates = false, withTypes = false, withLabel = false } = {}
) => {
  try {
    const before = plain(beforeDoc);
    const after = plain(afterDoc);
    if (!before || !after) return null;

    const changes = diffSubscription(before, after, { paths, lenientDates });

    if (withTypes) {
      const change = await typesChange(before, after);
      if (change) changes.push(change);
    }

    if (withLabel && idOf(before.data) !== idOf(after.data)) {
      const names = await namesOf(labelModel, [before.data, after.data]);
      changes.push(labelChange(before, after, names));
    }

    if (changes.length === 0) return null;

    return await logSubscriptionActivity(req, after, {
      action: "updated",
      message: describe(changes),
      changes,
    });
  } catch (error) {
    return failed(error);
  }
};

// One entry per subscription that a bulk edit really changed.
export const logBulkSubscriptionUpdate = async (
  req,
  beforeDocs,
  afterDocs,
  { paths, withLabel = false } = {}
) => {
  try {
    const beforeById = new Map(beforeDocs.map((doc) => [String(doc._id), doc]));
    const names = withLabel
      ? await namesOf(
          labelModel,
          [...beforeDocs, ...afterDocs].map((doc) => doc.data)
        )
      : new Map();
    const batchId = new mongoose.Types.ObjectId();
    const performedBy = actorId(req);

    const entries = afterDocs.flatMap((after) => {
      const before = beforeById.get(String(after._id));
      if (!before) return [];

      const changes = diffSubscription(before, after, { paths });
      const label = withLabel ? labelChange(before, after, names) : null;
      if (label) changes.push(label);
      if (changes.length === 0) return [];

      return [
        {
          entityType: SUBSCRIPTION_ENTITY,
          entityId: after._id,
          action: "updated",
          performedBy,
          changes,
          message: `${describe(changes)} (bulk update)`,
          meta: { ...snapshot(after), bulk: true, batchId },
        },
      ];
    });

    if (entries.length > 0) await ActivityLog.insertMany(entries);
    return entries.length;
  } catch (error) {
    return failed(error);
  }
};

// The whole subscription: completed, or back in progress
export const logSubscriptionProgress = (req, before, after) => {
  const completed = after?.progressStatus === "completed";
  const name = (value) => PROGRESS_NAMES[value] || value || null;

  return logSubscriptionActivity(req, after, {
    action: "status_changed",
    message: completed
      ? "marked the subscription as completed"
      : "moved the subscription back to in progress",
    changes: [
      {
        field: "progressStatus",
        from: name(before?.progressStatus),
        to: name(after?.progressStatus),
      },
    ],
  });
};

// One type of a subscription: completed, or back in progress
export const logSubscriptionTypeStatus = (req, subscription, type, status) => {
  const typeName = type?.name || "a type";

  return logSubscriptionActivity(req, subscription, {
    action: "type_status_changed",
    message:
      status === "completed"
        ? `marked the type "${typeName}" as completed`
        : `moved the type "${typeName}" back to in progress`,
    meta: { typeId: type?._id, typeName, status },
  });
};

// An admin deleted a type: one entry on every subscription that had it.
export const logSubscriptionTypeDeleted = async (req, subscriptions, type) => {
  try {
    if (subscriptions.length === 0) return 0;

    const performedBy = actorId(req);

    await ActivityLog.insertMany(
      subscriptions.map((subscription) => ({
        entityType: SUBSCRIPTION_ENTITY,
        entityId: subscription._id,
        action: "updated",
        performedBy,
        message: `removed the type "${type.name}" (the type was deleted)`,
        meta: {
          ...snapshot(subscription),
          typeId: type._id,
          typeName: type.name,
          typeDeleted: true,
        },
      }))
    );

    return subscriptions.length;
  } catch (error) {
    return failed(error);
  }
};

// What the client gets for one entry.
const present = (entry, admin) => {
  const meta = entry.meta || {};

  return {
    _id: entry._id,
    subscriptionId: entry.entityId,
    action: entry.action,
    message: entry.message || "",
    createdAt: entry.createdAt,
    performedBy: entry.performedBy
      ? {
          _id: entry.performedBy._id,
          name: entry.performedBy.name,
          avatar: entry.performedBy.avatar,
        }
      : null,
    subscription: {
      clientName: meta.clientName || "",
      companyName: meta.companyName || "",
    },
    bulk: Boolean(meta.bulk),
    changes: (entry.changes || []).map((change) => {
      const info = fieldInfo(change.field) || {};
      const hidden = info.kind === "secret" || (info.adminOnly && !admin);

      return {
        field: change.field,
        label: info.label || change.field,
        kind: hidden ? "hidden" : info.kind || "text",
        from: hidden ? null : change.from ?? null,
        to: hidden ? null : change.to ?? null,
      };
    }),
  };
};

// Newest first. Without a subscriptionId: every subscription's activity.
export const listSubscriptionActivity = async ({
  subscriptionId,
  limit = 50,
  skip = 0,
  admin = false,
} = {}) => {
  const filter = { entityType: SUBSCRIPTION_ENTITY };
  if (subscriptionId) filter.entityId = subscriptionId;

  const [entries, total] = await Promise.all([
    ActivityLog.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      // The schema's ref does not match the user model's name, so the model
      // is given here.
      .populate({ path: "performedBy", model: userModel, select: "name avatar" })
      .lean(),
    ActivityLog.countDocuments(filter),
  ]);

  return {
    activities: entries.map((entry) => present(entry, admin)),
    total,
  };
};
