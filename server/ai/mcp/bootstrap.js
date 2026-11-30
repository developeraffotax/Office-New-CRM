// Register every Mongoose model the tools look up by name, then connect Mongo.
// The MCP server runs as its own process, so nothing has registered your models for it.
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import mongoose from "mongoose";
import { CONFIG } from "../agent/tools/shared.js";

const MODELS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../models");

export async function bootCrm() {
  // 1. The core models: sign-in and the CRM tools can't work without them, so a failure here stops the server.
  await import("../../models/userModel.js");
  await import("../../models/roleModel.js");
  await import("../../models/taskModel.js");
  await import("../../models/jobsModel.js");
  await import("../../models/leadModel.js");
  await import("../../models/ticketModel.js");

  // 2. Everything else in server/models (HR, hrProduct, hrRole, departments, ...). Best effort: a file that fails
  //    to load is reported and skipped. Switch off with MCP_AUTOLOAD_MODELS=false and import them by hand here instead.
  if (process.env.MCP_AUTOLOAD_MODELS !== "false") {
    let files = [];
    try {
      files = (await fs.readdir(MODELS_DIR)).filter((f) => f.endsWith(".js")).sort();
    } catch (err) {
      console.error(`[mcp] could not read ${MODELS_DIR}: ${err.message}`);
    }
    for (const f of files) {
      try {
        await import(pathToFileURL(path.join(MODELS_DIR, f)).href);
      } catch (err) {
        console.error(`[mcp] skipped model file ${f}: ${err.message}`);
      }
    }
  }

  // 3. Forms: only useful (and only imported) when get_form_schema is exposed.
  const { isExposed } = await import("./tools.js");
  if (isExposed("get_form_schema")) await import("../agent/forms/registerForms.js");

  // 4. Check that every model the tools need is there, so a wrong name shows up at startup, not mid-conversation.
  const registered = new Set(mongoose.modelNames().map((n) => n.toLowerCase()));
  for (const [key, cfg] of Object.entries(CONFIG)) {
    if (!cfg.model.some((n) => registered.has(n.toLowerCase()))) {
      console.error(
        `[mcp] model "${key}" is not registered (looked for: ${cfg.model.join(", ")}). Tools that use it will fail or leave names out.` +
          ` Fix the name in CONFIG (ai/agent/tools/shared.js) or make sure its file is in server/models.`
      );
    }
  }

  const { connectDB } = await import("../../config/db.js");
  await connectDB();
}
