import mongoose from "mongoose";

// Who may be picked as a job's Owner (job.lead) and Lead (job.leadUser).
// One document for the whole CRM. Admins manage it from the Jobs page.
// An empty list means "not set yet": the Jobs page then offers every job user.
const jobRoleUsersSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: "jobs",
      unique: true,
    },
    ownerUsers: [{ type: mongoose.Schema.Types.ObjectId, ref: "Users" }],
    leadUsers: [{ type: mongoose.Schema.Types.ObjectId, ref: "Users" }],
  },
  { timestamps: true }
);

export default mongoose.model("JobRoleUsers", jobRoleUsersSchema);
