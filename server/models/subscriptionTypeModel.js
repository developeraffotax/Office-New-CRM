import mongoose from "mongoose";

// The kinds of work a subscription covers (Bookkeeping, Accounts, ...).
// Admins manage this list from the Subscriptions page.
const subscriptionTypeSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    color: {
      type: String,
      default: "#254e7f",
    },
  },
  { timestamps: true }
);

export default mongoose.model("SubscriptionType", subscriptionTypeSchema);
