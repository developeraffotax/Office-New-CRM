import mongoose from "mongoose";
import { generateRef } from "../utils/generateRef.js";

// Comment Schema
const commentsSchema = new mongoose.Schema(
  {
    user: Object,
    comment: String,
    commentReplies: [Object],
    senderId: { type: String },
    likes: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    status: {
      type: String,
      default: "unread",
    },
  },

  { timestamps: true }
);

const activitySchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Users",
    },
    activity: { type: String },
  },
  { timestamps: true }
);

const labelSchema = new mongoose.Schema({
  name: { type: String },
  color: { type: String },
});

const subtask = new mongoose.Schema(
  {
    subTask: {
      type: String,
      trim: true,
    },
    status: {
      type: String,
      default: "process",
    },
    order: {
      type: Number,
    },
    
  },
  { timestamps: true }
);

const taskSchema = new mongoose.Schema(
  {
    // project: {
    //   _id: {
    //     type: String,
    //   },
    //   projectName: {
    //     type: String,
    //   },
    //   users_list: [Object],
    //   status: { type: String },
    // },

     project: { type: mongoose.Schema.Types.ObjectId, ref: "Projects" },

    jobHolder: {
      type: String,
    },
    task: {
      type: String,
      trim: true,
    },
    hours: {
      type: String,
    },
    startDate: {
      type: Date,
      default: () => new Date(),
    },
    deadline: {
      type: Date,
      default: () => new Date(),
    },


    taskDate: {
      type: Date,
      default: Date.now,
    },



    status: {
      type: String,
    },
    lead: {
      type: String,
    },
     leadUser: {
      type: String,
    },
    
    estimate_Time: {
      type: String,
      default: "Om",
    },
    comments: [commentsSchema],
    labal: labelSchema,
    activities: [activitySchema],
    subtasks: [subtask],
    recurring: {
      type: String,
      // enum: ["2_minutes", "daily", "weekly", "monthly", "quarterly"],
      default: "",
    },
    nextRecurringDate: {
      type: Date,
      default: () => new Date(),
    },

    deleteCompletedRecurringSubtasks: {
      type: Boolean,
      default: false,
    },


    taskRef: { type: Number, unique: true },

    // Earlier, shared position in the Tasks list (one value for every user).
    // No longer read or written: the list now uses `orderByUser`.
    order: { type: Number },

    // Manual place in the Tasks list, set by drag and drop, kept per user:
    // { <user id>: <task id> }. Each user arranges the list for themselves.
    // The value names a place by a task id ("where that task was created");
    // a task the user never dragged has no entry for them and sits at its own
    // place, i.e. in creation order. Left out of normal queries (select: false).
    orderByUser: {
      type: Map,
      of: mongoose.Schema.Types.ObjectId,
      select: false,
    },


    docLink: {
  type: String,
  default: "",
  trim: true,
},



  },

  { timestamps: true }
);




taskSchema.index({
  status: 1,
  jobHolder: 1
});

taskSchema.pre("save", async function (next) {
  if (this.taskRef) return next();
  this.taskRef = await generateRef("task");
  next();
});

export default mongoose.model("Tasks", taskSchema);
