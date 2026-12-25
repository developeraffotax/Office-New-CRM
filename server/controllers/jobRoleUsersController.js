import mongoose from "mongoose";
import jobRoleUsersModel from "../models/jobRoleUsersModel.js";
import userModel from "../models/userModel.js";

const SETTINGS_KEY = "jobs";

// Saved ids -> [{ _id, name }] of the users that still exist and are active,
// in the same order the other user lists use.
const resolveLists = async (settings) => {
  const ownerIds = (settings?.ownerUsers || []).map(String);
  const leadIds = (settings?.leadUsers || []).map(String);
  const allIds = [...new Set([...ownerIds, ...leadIds])];

  if (allIds.length === 0) return { ownerUsers: [], leadUsers: [] };

  const users = await userModel
    .find({ _id: { $in: allIds }, isActive: { $ne: false } })
    .select("name")
    .sort({ order: 1 })
    .lean();

  const pick = (ids) => users.filter((user) => ids.includes(String(user._id)));

  return { ownerUsers: pick(ownerIds), leadUsers: pick(leadIds) };
};

// undefined -> the list was not sent; null -> it was sent but is not a list of ids
const cleanIds = (value) => {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) return null;

  const ids = value.map((item) => String(item?._id ?? item));
  if (ids.some((id) => !mongoose.isObjectIdOrHexString(id))) return null;

  return [...new Set(ids)];
};

// Get the Owner and Lead user lists
export const getJobRoleUsers = async (req, res) => {
  try {
    const settings = await jobRoleUsersModel
      .findOne({ key: SETTINGS_KEY })
      .lean();

    res.status(200).send({
      success: true,
      message: "Job owner and lead users",
      ...(await resolveLists(settings)),
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "Error while getting job owner and lead users!",
      error: error.message,
    });
  }
};

// Replace the Owner and/or Lead user list (admin only, see the route)
export const updateJobRoleUsers = async (req, res) => {
  try {
    const ownerIds = cleanIds(req.body?.ownerUsers);
    const leadIds = cleanIds(req.body?.leadUsers);

    if (ownerIds === null || leadIds === null) {
      return res.status(400).send({
        success: false,
        message: "Owner and lead users must be lists of user ids!",
      });
    }

    if (ownerIds === undefined && leadIds === undefined) {
      return res.status(400).send({
        success: false,
        message: "No owner or lead users provided!",
      });
    }

    // Keep only ids of users that exist
    const sentIds = [...new Set([...(ownerIds || []), ...(leadIds || [])])];
    const existing = sentIds.length
      ? await userModel.find({ _id: { $in: sentIds } }).select("_id").lean()
      : [];
    const existingIds = new Set(existing.map((user) => String(user._id)));
    const onlyExisting = (ids) => ids.filter((id) => existingIds.has(id));

    const update = {};
    if (ownerIds !== undefined) update.ownerUsers = onlyExisting(ownerIds);
    if (leadIds !== undefined) update.leadUsers = onlyExisting(leadIds);

    const settings = await jobRoleUsersModel
      .findOneAndUpdate(
        { key: SETTINGS_KEY },
        { $set: update },
        { new: true, upsert: true, setDefaultsOnInsert: true }
      )
      .lean();

    res.status(200).send({
      success: true,
      message: "Owner and lead users updated!",
      ...(await resolveLists(settings)),
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "Error while updating job owner and lead users!",
      error: error.message,
    });
  }
};
