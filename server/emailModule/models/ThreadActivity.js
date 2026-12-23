import mongoose from "mongoose";

const ThreadActivitySchema = new mongoose.Schema(
  {
    threadId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "EmailThread",
      required: true,
      index: true,
    },

    action: {
      type: String,
      required: true,
      enum: [
        "thread_created",
        "thread_deleted",
        "thread_replied",
        "thread_forwarded",
        "thread_read",
        "thread_unread",
        "thread_starred",
        "thread_unstarred",

        "category_changed",
        "user_changed",
        "status_changed",
        "lead_changed",
        "ticket_changed",

        // email automation (auto-reply / follow-ups)
        "automation_created",
        "automation_updated",
        "automation_paused",
        "automation_resumed",
        "automation_stopped",
        "auto_reply_sent",
        "auto_followup_sent",
      ],
    },

    field: {
      type: String,
    },

    oldValue: String,

    newValue: String,

    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Users",
      required: true,
    },

    metadata: mongoose.Schema.Types.Mixed,
  },
  {
    timestamps: true,
  }
);

export default mongoose.model("ThreadActivity", ThreadActivitySchema);