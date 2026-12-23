import mongoose from "mongoose";
import subscriptionModel from "../models/subscriptionModel.js";
import { listSubscriptionActivity } from "../services/activityLog/subscriptionActivityService.js";
import { isAdmin, isTeamLead } from "../utils/checkPermission.js";
import { getUserAndJuniorNames } from "../utils/getUserAndJuniorIds.js";

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

const paging = (query = {}) => {
  const limit = parseInt(query.limit, 10);
  const skip = parseInt(query.skip, 10);

  return {
    limit: Math.min(Math.max(limit || DEFAULT_LIMIT, 1), MAX_LIMIT),
    skip: Math.max(skip || 0, 0),
  };
};

// Same rule as the subscriptions list: an admin sees every subscription, a
// team lead their own and their juniors', anyone else only their own.
const canSeeSubscription = async (req, subId) => {
  if (isAdmin(req)) return true;

  const holders = isTeamLead(req)
    ? await getUserAndJuniorNames(req.user.user._id)
    : [req.user.user.name];

  const found = await subscriptionModel.exists({
    _id: subId,
    "job.jobHolder": { $in: holders },
  });

  return Boolean(found);
};

// Activity of one subscription, newest first
export const getSubscriptionActivity = async (req, res) => {
  try {
    const subId = req.params.id;

    if (!mongoose.isObjectIdOrHexString(subId)) {
      return res.status(404).send({
        success: false,
        message: "Subscription not found!",
      });
    }

    if (!(await canSeeSubscription(req, subId))) {
      return res.status(403).send({
        success: false,
        message: "You cannot see this subscription's activity!",
      });
    }

    const { activities, total } = await listSubscriptionActivity({
      subscriptionId: subId,
      ...paging(req.query),
      admin: isAdmin(req),
    });

    res.status(200).send({
      success: true,
      message: "Subscription activity",
      activities,
      total,
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "Error while getting the subscription's activity!",
      error: error.message,
    });
  }
};

// Activity of every subscription, deleted ones included. Admins only.
export const getAllSubscriptionActivity = async (req, res) => {
  try {
    if (!isAdmin(req)) {
      return res.status(403).send({
        success: false,
        message: "Only an admin can see all subscription activity!",
      });
    }

    const { activities, total } = await listSubscriptionActivity({
      ...paging(req.query),
      admin: true,
    });

    res.status(200).send({
      success: true,
      message: "Subscription activity",
      activities,
      total,
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "Error while getting subscription activity!",
      error: error.message,
    });
  }
};
