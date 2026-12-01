// ai/models/hrdoc.models.js
// Bookkeeping for the HR Google Doc sync (services/hrDocs.sync.js): one record per HR task that has a doc.
// It remembers what was last indexed, so a run can tell cheaply which docs changed.
import mongoose from "mongoose";
const { Schema } = mongoose;

const HrDocSync = mongoose.model(
  "HrDocSync",
  new Schema(
    {
      hrTaskId: { type: Schema.Types.ObjectId, required: true, unique: true }, // HR._id
      hrTaskRef: { type: Number, index: true }, // HR.hrTaskRef, for humans
      docId: String, // Google file id taken from HR.productLink
      documentId: { type: Schema.Types.ObjectId }, // KbDocument that owns the chunks
      modifiedTime: String, // Drive modifiedTime at the last successful index
      textHash: String, // sha256 of the cleaned doc text
      headerHash: String, // sha256 of the title/department/link header, so renaming a task refreshes its chunks
      chunkCount: { type: Number, default: 0 },
      status: { type: String, enum: ["ok", "error"], default: "ok" },
      error: String,
      lastCheckedAt: Date,
      lastSyncedAt: Date,
    },
    { timestamps: true }
  )
);

export { HrDocSync };