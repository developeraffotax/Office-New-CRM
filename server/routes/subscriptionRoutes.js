import express from "express";
import { requiredSignIn } from "../middlewares/authMiddleware.js";
import {
  addDatalabel,
  copySubscription,
  createSubscription,
  deleteSubscription,
  fetchAllSubscription,
  fetchSingleSubscription,
  markSubscriptionCompleted,
  markSubscriptionInProgress,
  setSubscriptionTypeStatus,
  updateBulkSubscription,
  updateSingleField,
  updateSubscription,
} from "../controllers/subscriptionController.js";
import {
  createSubscriptionType,
  deleteSubscriptionType,
  getSubscriptionTypes,
  updateSubscriptionType,
} from "../controllers/subscriptionTypeController.js";
import {
  getAllSubscriptionActivity,
  getSubscriptionActivity,
} from "../controllers/subscriptionActivityController.js";

const router = express.Router();

// Subscription types (Bookkeeping, Accounts, ...). Everyone signed in can read
// them; the controller lets only an admin add, rename or delete.
router.get("/types", requiredSignIn, getSubscriptionTypes);
router.post("/types", requiredSignIn, createSubscriptionType);
router.put("/types/:id", requiredSignIn, updateSubscriptionType);
router.delete("/types/:id", requiredSignIn, deleteSubscriptionType);

// Activity: what users did to subscriptions. The first one is for admins (the
// controller checks), the second for whoever can see that subscription.
router.get("/activity", requiredSignIn, getAllSubscriptionActivity);
router.get("/:id/activity", requiredSignIn, getSubscriptionActivity);

// Create Subscription
router.post("/create/subscription", requiredSignIn, createSubscription);

// Update Subscription
router.put("/update/subscription/:id", requiredSignIn, updateSubscription);

// Update Single Subscription
router.put("/update/single/:id", requiredSignIn, updateSingleField);

// Get All Scubscription
router.get("/fetch/all", requiredSignIn, fetchAllSubscription);

// Get Single Scubscription
router.get("/fetch/single/:id", fetchSingleSubscription);

// Delete Scubscription
router.delete("/delete/:id", requiredSignIn, deleteSubscription);
// Subscription
router.put("/lable/:id", requiredSignIn, addDatalabel);
//
router.put("/multiple/updates", requiredSignIn, updateBulkSubscription);




router.patch("/:id/in-progress", requiredSignIn, markSubscriptionInProgress);
router.patch("/:id/completed", requiredSignIn,  markSubscriptionCompleted);
// One type of a subscription: completed, or back in progress
router.patch("/:id/types/:typeId/status", requiredSignIn, setSubscriptionTypeStatus);
router.post("/:id/copy", requiredSignIn,  copySubscription);

export default router;
