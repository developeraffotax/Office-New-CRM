import mongoose from "mongoose";
import labelModel from "../models/labelModel.js";
import subscriptionModel from "../models/subscriptionModel.js";
import userModel from "../models/userModel.js";
import { isAdmin, isTeamLead } from "../utils/checkPermission.js";
import { getUserAndJuniorIds, getUserAndJuniorNames } from "../utils/getUserAndJuniorIds.js";
import {
  logBulkSubscriptionUpdate,
  hasCompletedType,
  logSubscriptionActivity,
  logSubscriptionProgress,
  logSubscriptionTypeStatus,
  logSubscriptionUpdate,
  snapshotSubscriptions,
} from "../services/activityLog/subscriptionActivityService.js";

// Turns the `subscriptionTypes` sent by the client into a clean list of type
// ids. Returns undefined when the field was not sent, so callers can leave the
// stored value alone.
const cleanTypeIds = (value) => {
  if (!Array.isArray(value)) return undefined;

  const ids = value
    .map((item) => (item && typeof item === "object" ? item._id : item))
    .filter((id) => mongoose.isObjectIdOrHexString(id))
    .map(String);

  return [...new Set(ids)];
};

// Everything the details popup shows.
const withDetails = (query) =>
  query
    .populate("data")
    .populate("subscriptionTypes")
    // The schema's ref for these two does not match the user model's name,
    // so the model is given here.
    .populate({ path: "completedBy", model: userModel, select: "name" })
    .populate({ path: "progressedBy", model: userModel, select: "name" });

// Create Subscription
export const createSubscription = async (req, res) => {
  try {
    const {
      clientName,
      regNumber,
      companyName,
      email,
      totalHours,
      currentDate,
              paymentDate,
      source,
      clientType,
      partner,
      country,
      fee,
      ctLogin,
      pyeLogin,
      trLogin,
      vatLogin,
      ctPassword,
      pyePassword,
      trPassword,
      vatPassword,
      authCode,
      utr,
      job,
      subscriptionTypes,
    } = req.body;

    if (!clientName) {
      return res.status(400).send({
        success: false,
        message: "Client name is required!",
      });
    }
    if (!companyName) {
      return res.status(400).send({
        success: false,
        message: "Company name is required!",
      });
    }

    const subscription = await subscriptionModel.create({
      clientName,
      regNumber,
      companyName,
      email,
      totalHours,
      currentDate,
              paymentDate,
      source,
      clientType,
      partner,
      country,
      fee,
      ctLogin,
      pyeLogin,
      trLogin,
      vatLogin,
      ctPassword,
      pyePassword,
      trPassword,
      vatPassword,
      authCode,
      utr,
      job,
      subscriptionTypes: cleanTypeIds(subscriptionTypes) || [],
    });

    await logSubscriptionActivity(req, subscription, {
      action: "created",
      message: "created the subscription",
    });

    res.status(200).send({
      success: true,
      message: "Subscription created successfully!",
      subscription: subscription,
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "Error while create subscription!",
      error: error,
    });
  }
};

// Update Subscription
export const updateSubscription = async (req, res) => {
  try {
    const subId = req.params.id;
    const {
      clientName,
      regNumber,
      companyName,
      email,
      totalHours,
      currentDate,
      paymentDate,
      source,
      clientType,
      partner,
      country,
      fee,
      ctLogin,
      pyeLogin,
      trLogin,
      vatLogin,
      ctPassword,
      pyePassword,
      trPassword,
      vatPassword,
      authCode,
      utr,
      job,
      subscriptionTypes,
    } = req.body;

    if (!clientName) {
      return res.status(400).send({
        success: false,
        message: "Client name is required!",
      });
    }
    if (!companyName) {
      return res.status(400).send({
        success: false,
        message: "Company name is required!",
      });
    }

    const existingSub = await subscriptionModel.findById(subId);

    if (!existingSub) {
      return res.status(200).send({
        success: false,
        message: "Subscription not found!",
      });
    }

    // Only touched when the client sent the field.
    const typeIds = cleanTypeIds(subscriptionTypes);

    const subscription = await subscriptionModel.findByIdAndUpdate(
      { _id: existingSub._id },
      {
        clientName,
        regNumber,
        companyName,
        email,
        totalHours,
        currentDate,
        paymentDate,
        source,
        clientType,
        partner,
        country,
        fee,
        ctLogin,
        pyeLogin,
        trLogin,
        vatLogin,
        ctPassword,
        pyePassword,
        trPassword,
        vatPassword,
        authCode,
        utr,
        job,
        ...(typeIds
          ? {
              subscriptionTypes: typeIds,
              // A type taken off the subscription is not a completed type
              // of it any more.
              completedTypes: (existingSub.completedTypes || [])
                .map(String)
                .filter((id) => typeIds.includes(id)),
            }
          : {}),
      },
      { new: true }
    );

    await logSubscriptionUpdate(req, existingSub, subscription, {
      lenientDates: true,
      withTypes: true,
    });

    res.status(200).send({
      success: true,
      message: "Subscription update successfully!",
      subscription: subscription,
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "Error while update subscription!",
      error: error,
    });
  }
};









export const updateSingleField = async (req, res) => {

  const allowedFields = {
  "job.jobHolder": "jobHolder",
  "job.billingStart": "billingStart",
  "job.billingEnd": "billingEnd",
  "job.deadline": "deadline",
  "job.lead": "lead",
  "job.fee": "fee",
  note: "note",
  status: "status",
  subscription: "subscription",
  source: "source",
  completedAt: "completedAt",
  paymentDate: "paymentDate",
};


  try {
    const subId = req.params.id;
    const body = req.body;

    // Build update object by including only fields present in the request body
    const updateFields = Object.entries(allowedFields).reduce((acc, [key, bodyKey]) => {
      if (body[bodyKey] !== undefined) {
        acc[key] = body[bodyKey];
      }
      return acc;
    }, {});

    if (Object.keys(updateFields).length === 0) {
      return res.status(400).send({
        success: false,
        message: "No valid fields provided for update.",
      });
    }

    // What it was before, for the activity log
    const [previous] = await snapshotSubscriptions([subId]);

    const updatedSubscription = await subscriptionModel.findByIdAndUpdate(
      subId,
      { $set: updateFields },
      { new: true }
    );

    if (!updatedSubscription) {
      return res.status(404).send({
        success: false,
        message: "Subscription not found!",
      });
    }

    await logSubscriptionUpdate(req, previous, updatedSubscription, {
      paths: Object.keys(updateFields),
    });

     res.status(200).send({
      success: true,
      message: "Subscription updated successfully!",
      subscription: updatedSubscription,
    });
  } catch (error) {
    console.error(error);
    res.status(500).send({
      success: false,
      message: "Error while updating subscription!",
      error: error.message,
    });
  }
};











 

// Get All Subcription
export const fetchAllSubscription = async (req, res) => {

   const { progressStatus="in_progress" } = req.query;

   const isUserAdmin = isAdmin(req);
   const isUserTeamLead = isTeamLead(req);


  //  const userIds = await getUserAndJuniorIds(req.user.user._id);

  const filters = {};


  if(!isUserAdmin) {


    if(isUserTeamLead) {
      const leadAndJuniorsNamesArr = await getUserAndJuniorNames(req.user.user._id);
      filters["job.jobHolder"] = {$in: leadAndJuniorsNamesArr}


    }else  {

      filters["job.jobHolder"] = req.user.user.name
    }
    
    

  }

   
  // console.log("REQ >>>>>>>>>>>>>>>>>>>>", req?.user?.user)

  if (progressStatus) {
    filters.progressStatus = progressStatus;
  }

  try {
    const subscriptions = await subscriptionModel
      .find(filters)
      .sort({ createdAt: -1 })
      .populate("data")
      .populate("subscriptionTypes");

    res.status(200).send({
      success: true,
      message: "Subscription lists",
      subscriptions: subscriptions,
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "Error while get all subscriptions list!",
      error: error,
    });
  }
};

// Fetch Single Subcription
export const fetchSingleSubscription = async (req, res) => {
  try {
    const subId = req.params.id;
    const subscription = await withDetails(subscriptionModel.findById(subId));

    res.status(200).send({
      success: true,
      message: "Single Subscription ",
      subscription: subscription,
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "Error while get single subscription!",
      error: error,
    });
  }
};

// Remove Subcription
export const deleteSubscription = async (req, res) => {
  try {
    const subId = req.params.id;

    const isExisting = await subscriptionModel.findById(subId);

    if (!isExisting) {
      return res.status(400).send({
        success: false,
        message: "Subscription not found!",
      });
    }
    await subscriptionModel.findByIdAndDelete(isExisting._id);

    await logSubscriptionActivity(req, isExisting, {
      action: "deleted",
      message: "deleted the subscription",
    });

    res.status(200).send({
      success: true,
      message: "Subscription deleted successfully! ",
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "Error while delete subscription!",
      error: error,
    });
  }
};

// Add data Label
export const addDatalabel = async (req, res) => {
  try {
    const jobId = req.params.id;
    const { labelId } = req.body;

    const label = await labelModel.findById(labelId);

    const job = await subscriptionModel.findById(jobId);

    if (!job) {
      return res.status(400).send({
        success: false,
        message: "Subscription not found!",
      });
    }

    const updateJob = await subscriptionModel.findByIdAndUpdate(
      { _id: job._id },
      { data: label._id },
      { new: true }
    );

    await logSubscriptionUpdate(req, job, updateJob, {
      paths: [],
      withLabel: true,
    });

    res.status(200).send({
      success: true,
      message: "Data Label added!",
      job: updateJob,
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "Error in add job label!",
      error: error,
    });
  }
};

// Update Bulk Jobs
export const updateBulkSubscription = async (req, res) => {
  try {
    const {
      rowSelection,
      jobHolder,
      lead,
      billingStart,
      billingEnd,
      deadline,
      jobStatus,
      dataLabelId,
      source,
      fee,
    } = req.body;

 

    if (
      !rowSelection ||
      !Array.isArray(rowSelection) ||
      rowSelection.length === 0
    ) {
      return res.status(400).send({
        success: false,
        message: "No jobs selected for update.",
      });
    }

    let updateData = {};
    if (jobHolder) updateData["job.jobHolder"] = jobHolder;
    if (lead) updateData["job.lead"] = lead;
    if (billingStart) updateData["job.billingStart"] = billingStart;
    if (billingEnd) updateData["job.billingEnd"] = billingEnd;
    // The deadline is part of the job, like the two billing dates
    if (deadline) updateData["job.deadline"] = deadline;
    if (jobStatus) updateData.status = jobStatus;
    if (dataLabelId) updateData.data = dataLabelId;
    if (source) updateData.source = source;
    if (fee) updateData["job.fee"] = fee;

    // What the selected subscriptions were before, for the activity log
    const previous = await snapshotSubscriptions(rowSelection);

    const updatedJobs = await subscriptionModel.updateMany(
      {
        _id: { $in: rowSelection },
      },
      { $set: updateData },
      { multi: true }
    );

    if (updatedJobs.modifiedCount > 0) {
      await logBulkSubscriptionUpdate(
        req,
        previous,
        await snapshotSubscriptions(rowSelection),
        { paths: Object.keys(updateData), withLabel: Boolean(dataLabelId) }
      );
    }

    // Check if any jobs were updated
    if (updatedJobs.modifiedCount === 0) {
      return res.status(404).send({
        success: false,
        message: "No subscription job were updated.",
      });
    }

    res.status(200).send({
      success: true,
      message: "Subscription jobs update successfully!",
      updatedJobs,
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "Error in update bulk jobs !",
      error: error,
    });
  }
};



















// Mark Subscription as In Progress
export const markSubscriptionInProgress = async (req, res) => {
  try {
    const subId = req.params.id;

    const existingSub = await subscriptionModel.findById(subId);

    if (!existingSub) {
      return res.status(404).send({
        success: false,
        message: "Subscription not found!",
      });
    }

    const subscription = await subscriptionModel.findByIdAndUpdate(
      { _id: existingSub._id },
      { progressStatus: "in_progress", progressedBy: req.user.user._id, progressedAt: new Date() },
      { new: true }
    );

    await logSubscriptionProgress(req, existingSub, subscription);

    res.status(200).send({
      success: true,
      message: "Subscription marked as in progress!",
      subscription: subscription,
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "Error while marking subscription as in progress!",
      error: error,
    });
  }
};

// Mark Subscription as Completed
export const markSubscriptionCompleted = async (req, res) => {
  try {
    const subId = req.params.id;
    const userId = req.user.user._id;

    const existingSub = await subscriptionModel.findById(subId);

    if (!existingSub) {
      return res.status(404).send({
        success: false,
        message: "Subscription not found!",
      });
    }

    const subscription = await subscriptionModel.findByIdAndUpdate(
      { _id: existingSub._id },
      { progressStatus: "completed", completedBy: userId, completedAt: new Date() },
      { new: true }
    );

    await logSubscriptionProgress(req, existingSub, subscription);

    res.status(200).send({
      success: true,
      message: "Subscription marked as completed!",
      subscription: subscription,
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "Error while marking subscription as completed!",
      error: error,
    });
  }
};

// Mark one type of a subscription as completed, or put it back in progress
export const setSubscriptionTypeStatus = async (req, res) => {
  try {
    const { id: subId, typeId } = req.params;
    const { status } = req.body;

    if (!["completed", "in_progress"].includes(status)) {
      return res.status(400).send({
        success: false,
        message: 'Status must be "completed" or "in_progress".',
      });
    }

    if (
      !mongoose.isObjectIdOrHexString(subId) ||
      !mongoose.isObjectIdOrHexString(typeId)
    ) {
      return res.status(404).send({
        success: false,
        message: "Subscription not found!",
      });
    }

    // What it was before, for the activity log
    const [previous] = await snapshotSubscriptions([subId]);

    // Matches only when the subscription has this type.
    const subscription = await withDetails(
      subscriptionModel.findOneAndUpdate(
        { _id: subId, subscriptionTypes: typeId },
        status === "completed"
          ? { $addToSet: { completedTypes: typeId } }
          : { $pull: { completedTypes: typeId } },
        { new: true }
      )
    );

    if (!subscription) {
      const exists = await subscriptionModel.exists({ _id: subId });

      return res.status(404).send({
        success: false,
        message: exists
          ? "This subscription does not have that type!"
          : "Subscription not found!",
      });
    }

    // Asking for the status a type already has changes nothing: not logged.
    if (
      !previous ||
      hasCompletedType(previous, typeId) !== (status === "completed")
    ) {
      const type = (subscription.subscriptionTypes || []).find(
        (item) => String(item?._id ?? item) === String(typeId)
      );

      await logSubscriptionTypeStatus(
        req,
        subscription,
        type?.name ? type : { _id: typeId },
        status
      );
    }

    res.status(200).send({
      success: true,
      message:
        status === "completed"
          ? "Type marked as completed!"
          : "Type marked as in progress!",
      subscription,
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "Error while updating the type's status!",
      error: error.message,
    });
  }
};

// Copy Subscription
export const copySubscription = async (req, res) => {
  try {
    const subId = req.params.id;

    const existingSub = await subscriptionModel.findById(subId);

    if (!existingSub) {
      return res.status(404).send({
        success: false,
        message: "Subscription not found!",
      });
    }

    const subData = existingSub.toObject();

    delete subData._id;
    delete subData.createdAt;
    delete subData.updatedAt;
    delete subData.__v;

    if (subData.job) {
      delete subData.job._id;
    }

    const copiedSubscription = await subscriptionModel.create({
      ...subData,
      clientName: `${subData.clientName}`,
      progressStatus: "in_progress",
      // The copy starts over: none of its types is done yet.
      completedTypes: [],
    });

    await logSubscriptionActivity(req, copiedSubscription, {
      action: "created",
      message: "created the subscription as a copy",
      meta: { copiedFrom: existingSub._id },
    });
    await logSubscriptionActivity(req, existingSub, {
      action: "copied",
      message: "copied the subscription",
      meta: { copiedTo: copiedSubscription._id },
    });

    res.status(200).send({
      success: true,
      message: "Subscription copied successfully!",
      subscription: copiedSubscription,
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "Error while copying subscription!",
      error: error,
    });
  }
};