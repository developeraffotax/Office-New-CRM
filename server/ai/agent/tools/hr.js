// ai/agent/tools/hr.js — HR task tools (the HR task library), kept separate from the CRM tools in crm.js.
// Read-only and admin-only, like the CRM tools.
//
// HR model, as I read it:
//   HR { title, hrTaskRef, department → departments, hrRole → hrRole, product → hrProduct, category, software,
//        description, productLink (the Google Doc link), position, users:[{ user → Users, status }] }
//   The Google Doc link is stored in productLink; docLink is not used. In the tools below "doc link" means productLink.
//
// HR tasks are assigned through HR.users[] (ObjectId refs), not jobHolder / leadUser, so the `as` option of the CRM tools
// does not apply here. Model names / name fields live in CONFIG (shared.js): hr, hrProduct, hrRole, department.
// The text INSIDE each HR Google Doc is in the knowledge base (synced by services/hrDocs.sync.js): use search_knowledge.
import mongoose from "mongoose";
import { ToolError } from "../toolkit.js";
import { CONFIG, P, obj, MAX_ROWS, ci, and, text, clip, model, range, groupCounts, requireAdmin } from "./shared.js";

// ---------- HR helpers ----------
/** id → display name for a referenced collection (selects only its one name field). Missing models just give an empty map. */
async function nameMap(key, ids) {
  const unique = [...new Set((ids || []).filter((v) => v && mongoose.isValidObjectId(String(v))).map(String))];
  if (!unique.length) return new Map();
  let M;
  try {
    M = model(key);
  } catch {
    return new Map();
  }
  const field = CONFIG[key].nameField;
  const docs = await M.find({ _id: { $in: unique } }).select(field).lean();
  return new Map(docs.map((d) => [String(d._id), d[field] ?? null]));
}

/** ids of hrProduct / hrRole / departments whose name contains `value`. Throws if that model isn't registered. */
async function idsByName(key, value) {
  const M = model(key);
  const docs = await M.find(text(CONFIG[key].nameField, value)).select("_id").limit(50).lean();
  return docs.map((d) => d._id);
}

/** The person an HR query is about: users[].user is an ObjectId, so only a real user id is accepted. */
async function hrPerson(userId) {
  if (!userId) return null;
  if (!mongoose.isValidObjectId(userId)) throw new ToolError("Invalid userId. Use find_user first.");
  const user = await model("user").findById(userId).select(CONFIG.user.nameField).lean();
  if (!user) throw new ToolError("User not found.");
  return { id: user._id, name: user[CONFIG.user.nameField] };
}

const hasPersonFilter = (person, status) => ({
  users: { $elemMatch: { user: person.id, ...(status ? { status: ci(status) } : {}) } },
});

/** Names for the department / role / product ids that appear in a set of HR rows. */
async function hrNames(rows) {
  const col = (f) => rows.map((r) => r[f]);
  const [department, role, product] = await Promise.all([
    nameMap("department", col("department")),
    nameMap("hrRole", col("hrRole")),
    nameMap("hrProduct", col("product")),
  ]);
  return { department, role, product };
}

/** Group counts where the group key is a reference id: swaps ids for names (falls back to the id string). */
async function groupNamed(Model, match, field, key) {
  const rows = await groupCounts(Model, match, field);
  const names = await nameMap(key, rows.map((r) => r.value));
  return rows.map((r) => {
    const k = String(r.value);
    return { value: names.get(k) ?? k, count: r.count };
  });
}

/** One compact HR task. Links are kept whole (not clipped); the users array is reduced to counts. */
function shapeHr(t, names, personId) {
  const tally = {};
  for (const u of t.users || []) {
    const s = u.status ?? "(none)";
    tally[s] = (tally[s] || 0) + 1;
  }
  const mine = personId ? (t.users || []).find((u) => String(u.user) === String(personId)) : null;
  return {
    ref: t.hrTaskRef ?? null,
    title: clip(t.title, 200),
    department: names.department.get(String(t.department)) ?? null,
    role: names.role.get(String(t.hrRole)) ?? null,
    product: names.product.get(String(t.product)) ?? null,
    category: t.category || null,
    software: t.software || null,
    description: clip(t.description || "", 300) || null,
    docLink: t.productLink || null, // the Google Doc link (stored in productLink)
    assignedUsers: (t.users || []).length,
    userStatusCounts: tally,
    ...(personId ? { personStatus: mine?.status ?? null } : {}),
    updatedAt: t.updatedAt,
  };
}

// ---------------------------------------------------------------- HR tasks
export const hrTools = [
  {
    name: "list_hr_tasks",
    description:
      "List HR tasks (the HR task library: title, department, role, product, software, description and Google Doc link). " +
      "Filter by department / role / product name, words in the title / software / category, whether it has a doc link, or a person it is assigned to. " +
      "Pass ref to open one task by its HR task number (also lists who it is assigned to and their status). " +
      "This returns the task record and its links, not the text inside the Google Doc; use search_knowledge for what a doc says.",
    parameters: obj({
      ref: { type: "integer", description: "HR task number (hrTaskRef) to open one task." },
      userId: { ...P.userId, description: "Only tasks assigned to this person, from find_user. Omit for everyone." },
      userStatus: { type: "string", description: "With userId: only where that person's status equals this text (the default value is No)." },
      department: { type: "string", description: "Department name (partial match)." },
      role: { type: "string", description: "HR role name (partial match)." },
      product: { type: "string", description: "HR product name (partial match)." },
      hasDocLink: { type: "boolean", description: "true: only tasks that have a Google Doc link; false: only tasks without one." },
      dateField: { type: "string", enum: ["created", "updated"], description: "Which date the period filters on. Default updated." },
      period: P.period, from: P.from, to: P.to, search: P.search, limit: P.limit,
    }),
    async execute(input, ctx) {
      requireAdmin(ctx);
      const H = CONFIG.hr;
      const HR = model("hr");
      const person = await hrPerson(input.userId);
      const [departmentIds, roleIds, productIds] = await Promise.all([
        input.department ? idsByName("department", input.department) : null,
        input.role ? idsByName("hrRole", input.role) : null,
        input.product ? idsByName("hrProduct", input.product) : null,
      ]);
      const dateField = { created: "createdAt", updated: "updatedAt" }[input.dateField || "updated"];
      const words = input.search && { $or: [text("title", input.search), text("software", input.search), text("category", input.search)] };
      const q = and(
        input.ref != null && { hrTaskRef: input.ref },
        person && hasPersonFilter(person, input.userStatus),
        departmentIds && { department: { $in: departmentIds } },
        roleIds && { hrRole: { $in: roleIds } },
        productIds && { product: { $in: productIds } },
        words,
        typeof input.hasDocLink === "boolean" && { productLink: input.hasDocLink ? { $nin: ["", null] } : { $in: ["", null] } },
        range(dateField, input)
      );
      const [rows, total] = await Promise.all([
        HR.find(q)
          .sort(input.period ? { [dateField]: -1 } : { position: 1, hrTaskRef: 1 })
          .limit(Math.min(input.limit || 15, MAX_ROWS))
          .select(H.select)
          .lean(),
        HR.countDocuments(q),
      ]);
      const names = await hrNames(rows);
      const tasks = rows.map((r) => shapeHr(r, names, person?.id));

      // Opening one task by number: add who it is assigned to (names + status), capped.
      if (input.ref != null && rows[0]) {
        const list = (rows[0].users || []).slice(0, 100);
        const userNames = await nameMap("user", list.map((u) => u.user));
        tasks[0].users = list.map((u) => ({ name: userNames.get(String(u.user)) ?? null, status: u.status ?? null }));
      }
      return { person: person?.name ?? null, total, tasks };
    },
  },
  {
    name: "get_hr_task_stats",
    description:
      "HR task numbers: how many HR tasks there are, grouped by department, product, role and category, how many have a Google Doc link, and, for one person, how many assigned tasks they have per status.",
    parameters: obj({
      userId: { ...P.userId, description: "Optional: only tasks assigned to this person, from find_user." },
      department: { type: "string", description: "Optional department name (partial match)." },
    }),
    async execute(input, ctx) {
      requireAdmin(ctx);
      const HR = model("hr");
      const person = await hrPerson(input.userId);
      const departmentIds = input.department ? await idsByName("department", input.department) : null;
      const q = and(person && hasPersonFilter(person), departmentIds && { department: { $in: departmentIds } });
      const [total, withDocLink, byDepartment, byProduct, byRole, byCategory, personStatus] = await Promise.all([
        HR.countDocuments(q),
        HR.countDocuments(and(q, { productLink: { $nin: ["", null] } })),
        groupNamed(HR, q, "department", "department"),
        groupNamed(HR, q, "product", "hrProduct"),
        groupNamed(HR, q, "hrRole", "hrRole"),
        groupCounts(HR, q, "category"),
        person
          ? HR.aggregate([
              { $match: q },
              { $unwind: "$users" },
              { $match: { "users.user": person.id } },
              { $group: { _id: "$users.status", n: { $sum: 1 } } },
              { $sort: { n: -1 } },
            ]).then((r) => r.map((g) => ({ value: g._id ?? "(none)", count: g.n })))
          : null,
      ]);
      return {
        person: person?.name ?? null,
        total, withDocLink, withoutDocLink: total - withDocLink,
        byDepartment, byProduct, byRole, byCategory,
        ...(personStatus ? { personStatus } : {}),
      };
    },
  },
];