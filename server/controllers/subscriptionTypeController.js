import mongoose from "mongoose";
import subscriptionModel from "../models/subscriptionModel.js";
import subscriptionTypeModel from "../models/subscriptionTypeModel.js";
import { isAdmin } from "../utils/checkPermission.js";
import { logSubscriptionTypeDeleted } from "../services/activityLog/subscriptionActivityService.js";

const COLOR_PATTERN = /^#[0-9a-f]{3,8}$/i;

const rejectNonAdmin = (req, res) => {
  if (isAdmin(req)) return false;

  res.status(403).send({
    success: false,
    message: "Only an admin can manage subscription types!",
  });
  return true;
};

// Same name in a different letter case counts as the same type.
const findByName = (name, excludeId) => {
  const query = { name };
  if (excludeId) query._id = { $ne: excludeId };

  return subscriptionTypeModel
    .findOne(query)
    .collation({ locale: "en", strength: 2 });
};

// Get all subscription types
export const getSubscriptionTypes = async (req, res) => {
  try {
    const types = await subscriptionTypeModel.find().sort({ name: 1 }).lean();

    res.status(200).send({
      success: true,
      message: "Subscription types",
      types,
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "Error while getting subscription types!",
      error: error.message,
    });
  }
};

// Create subscription type
export const createSubscriptionType = async (req, res) => {
  try {
    if (rejectNonAdmin(req, res)) return;

    const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
    const { color } = req.body;

    if (!name) {
      return res.status(400).send({
        success: false,
        message: "Type name is required!",
      });
    }

    if (await findByName(name)) {
      return res.status(400).send({
        success: false,
        message: `"${name}" already exists!`,
      });
    }

    const type = await subscriptionTypeModel.create({
      name,
      ...(COLOR_PATTERN.test(color || "") ? { color } : {}),
    });

    res.status(200).send({
      success: true,
      message: "Subscription type added!",
      type,
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "Error while creating subscription type!",
      error: error.message,
    });
  }
};

// Update subscription type
export const updateSubscriptionType = async (req, res) => {
  try {
    if (rejectNonAdmin(req, res)) return;

    const typeId = req.params.id;
    if (!mongoose.isObjectIdOrHexString(typeId)) {
      return res.status(404).send({
        success: false,
        message: "Subscription type not found!",
      });
    }

    const update = {};

    if (req.body.name !== undefined) {
      const name =
        typeof req.body.name === "string" ? req.body.name.trim() : "";

      if (!name) {
        return res.status(400).send({
          success: false,
          message: "Type name is required!",
        });
      }

      if (await findByName(name, typeId)) {
        return res.status(400).send({
          success: false,
          message: `"${name}" already exists!`,
        });
      }

      update.name = name;
    }

    if (COLOR_PATTERN.test(req.body.color || "")) {
      update.color = req.body.color;
    }

    if (Object.keys(update).length === 0) {
      return res.status(400).send({
        success: false,
        message: "No valid fields provided for update.",
      });
    }

    const type = await subscriptionTypeModel.findByIdAndUpdate(
      typeId,
      { $set: update },
      { new: true }
    );

    if (!type) {
      return res.status(404).send({
        success: false,
        message: "Subscription type not found!",
      });
    }

    res.status(200).send({
      success: true,
      message: "Subscription type updated!",
      type,
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "Error while updating subscription type!",
      error: error.message,
    });
  }
};

// Delete subscription type, and take it off every subscription that has it
export const deleteSubscriptionType = async (req, res) => {
  try {
    if (rejectNonAdmin(req, res)) return;

    const typeId = req.params.id;
    const type = mongoose.isObjectIdOrHexString(typeId)
      ? await subscriptionTypeModel.findById(typeId)
      : null;

    if (!type) {
      return res.status(404).send({
        success: false,
        message: "Subscription type not found!",
      });
    }

    // The subscriptions that are about to lose it, for the activity log
    const affected = await subscriptionModel
      .find({ subscriptionTypes: type._id })
      .select("clientName companyName")
      .lean()
      .catch(() => []);

    const { modifiedCount } = await subscriptionModel.updateMany(
      { $or: [{ subscriptionTypes: type._id }, { completedTypes: type._id }] },
      { $pull: { subscriptionTypes: type._id, completedTypes: type._id } }
    );

    await subscriptionTypeModel.findByIdAndDelete(type._id);

    await logSubscriptionTypeDeleted(req, affected, type);

    res.status(200).send({
      success: true,
      message: "Subscription type deleted!",
      removedFrom: modifiedCount,
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "Error while deleting subscription type!",
      error: error.message,
    });
  }
};
