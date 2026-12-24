import mongoose from "mongoose";
import Signature from "../models/signatureModel.js";
import userModel from "../models/userModel.js";
import { escapeRegex } from "../utils/escapeRegex.js";
import { canUseSignature, getSignatureAccess } from "../utils/signatureAccess.js";

// What the admin screens show about an assigned user
const USER_FIELDS = "name email avatar";

const notFound = (res) => res.status(404).json({ error: "Not found" });

// Keeps only ids of users that exist, without duplicates
async function resolveUserIds(input) {
  const ids = [
    ...new Set((Array.isArray(input) ? input : []).map((u) => String(u?._id || u))),
  ].filter((id) => mongoose.isValidObjectId(id));
  if (!ids.length) return [];

  const users = await userModel.find({ _id: { $in: ids } }).select("_id").lean();
  return users.map((u) => u._id);
}

// An admin gets every signature. Everyone else gets only the ones assigned to them,
// so every signature picker in the CRM is limited by this one query.
export const listSignatures = async (req, res) => {
  try {
    const access = await getSignatureAccess(req);
    if (!access.userId) return res.status(401).json({ error: "Unauthorized" });

    const search = req.query.search ? String(req.query.search) : "";
    // Callers send the company as "company" or "companyName", in any letter case
    const company = String(req.query.company || req.query.companyName || "")
      .trim()
      .toLowerCase();

    const query = {};

    // Filter by company if provided (affotax or outsource)
    if (company) query.company = company;
    if (!access.isAdmin) query.assignedUsers = access.userId;

    if (search) {
      const rx = new RegExp(escapeRegex(search), "i");
      query.$or = [{ name: rx }, { tags: { $in: [rx] } }];
    }

    let find = Signature.find(query).sort({ is_default: -1, created_at: -1 });
    // Who else has a signature is shown to admins only
    find = access.isAdmin
      ? find.populate("assignedUsers", USER_FIELDS)
      : find.select("-assignedUsers");

    const signatures = await find.lean();
    res.json({ data: signatures, canManage: access.isAdmin });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const getSignature = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return notFound(res);

    const access = await getSignatureAccess(req);
    const sig = await Signature.findById(req.params.id).lean();
    // "Not found" for a signature of someone else, so its existence is not revealed
    if (!sig || !canUseSignature(sig, access)) return notFound(res);

    if (!access.isAdmin) delete sig.assignedUsers;
    res.json({ data: sig });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const createSignature = async (req, res) => {
  try {
    const { name, company, html, is_default, assignedUsers } = req.body;

    const sig = new Signature({
      name,
      company,
      html,
      is_default: !!is_default,
      assignedUsers: await resolveUserIds(assignedUsers),
    });
    await sig.save();
    await sig.populate("assignedUsers", USER_FIELDS);

    res.status(201).json({ data: sig });
  } catch (err) {
    console.error(err.message);
    res.status(400).json({ error: err.message });
  }
};

export const updateSignature = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return notFound(res);

    const sig = await Signature.findById(req.params.id);
    if (!sig) return notFound(res);

    // Only the fields sent are changed
    const { name, company, html, is_default, assignedUsers } = req.body;
    if (name !== undefined) sig.name = name;
    if (company !== undefined) sig.company = company;
    if (html !== undefined) sig.html = html;
    if (is_default !== undefined) sig.is_default = !!is_default;
    if (assignedUsers !== undefined) sig.assignedUsers = await resolveUserIds(assignedUsers);

    // save() checks the company enum, and its pre-save hook clears the other defaults
    // of the same company when this one is the default
    await sig.save();
    await sig.populate("assignedUsers", USER_FIELDS);

    res.json({ data: sig });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

// Replaces the list of users a signature is assigned to
export const assignSignatureUsers = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return notFound(res);
    if (!Array.isArray(req.body.userIds)) {
      return res.status(400).json({ error: "userIds must be a list" });
    }

    const sig = await Signature.findByIdAndUpdate(
      req.params.id,
      { assignedUsers: await resolveUserIds(req.body.userIds) },
      { new: true },
    ).populate("assignedUsers", USER_FIELDS);
    if (!sig) return notFound(res);

    res.json({ data: sig });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

export const removeSignature = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return notFound(res);

    const sig = await Signature.findByIdAndDelete(req.params.id);
    if (!sig) return notFound(res);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const setDefaultSignature = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return notFound(res);

    const sig = await Signature.findById(req.params.id);
    if (!sig) return notFound(res);

    sig.is_default = true;
    // The pre-save hook in the model handles clearing other defaults FOR THAT COMPANY only
    await sig.save();
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
