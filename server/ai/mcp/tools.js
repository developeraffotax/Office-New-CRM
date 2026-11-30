// ai/mcp/tools.js — which tools the MCP server exposes, and the context each call runs with.
//
// The MCP server serves the SAME registry as the in-app agent (agent/tools/index.js): CRM, HR, knowledge base (RAG),
// datasets. A few tools only make sense inside the chat UI and are left out by default:
//   - propose_form_fill, propose_<action>: their result is shown to a person in the browser (draft / confirm button).
//     Over MCP nobody would see it, so the model would wrongly believe the person was asked.
//   - get_form_schema: only exists to feed propose_form_fill.
//   - read_attachment, fill_sheet_from_dataset, write_sheet_cells: work on files uploaded in the chat (POST /attachments)
//     and hand the result back as a browser download. MCP has neither.
// Override with MCP_EXCLUDE_TOOLS="name1,name2" (exact names). MCP_EXCLUDE_TOOLS="" exposes everything in the registry.
import { ALL_TOOLS } from "../agent/tools/index.js";

const DEFAULT_EXCLUDED = ["propose_form_fill", "get_form_schema", "read_attachment", "fill_sheet_from_dataset", "write_sheet_cells"];

// Tools that create files or records. Everything else is read-only (this drives the readOnlyHint annotation).
const WRITERS = new Set(["fill_sheet_from_dataset", "write_sheet_cells"]);
export const isReadOnly = (tool) => !WRITERS.has(tool.name) && !tool.name.startsWith("propose_");

const raw = process.env.MCP_EXCLUDE_TOOLS;
const custom = raw !== undefined;
const excluded = new Set(custom ? raw.split(",").map((s) => s.trim()).filter(Boolean) : DEFAULT_EXCLUDED);

if (custom) {
  const known = new Set(ALL_TOOLS.map((t) => t.name));
  for (const name of excluded) if (!known.has(name)) console.error(`[mcp] MCP_EXCLUDE_TOOLS: no tool called "${name}" (ignored).`);
}

// In the default mode, any propose_* tool you add later (agent/tools/actions.js) is excluded too.
const isExcluded = (tool) => excluded.has(tool.name) || (!custom && tool.name.startsWith("propose_"));

export const MCP_TOOLS = ALL_TOOLS.filter((t) => !isExcluded(t));
export const isExposed = (name) => MCP_TOOLS.some((t) => t.name === name);

/**
 * The `ctx` a tool receives. Same shape the in-app runtime builds (agent/runtime.js), minus the browser:
 * no streaming, no chat attachments, no per-request scope. Created fresh for every call, so source numbers ([n])
 * only mean something inside one call; the tool results also carry the file name and ids, which is what to cite.
 */
export function createToolContext(user) {
  const sources = [];
  return {
    user,
    scope: {},
    attachments: [],
    emit() {}, // nothing to stream to
    addSources(chunks) {
      return chunks.map((chunk) => {
        let i = sources.findIndex((s) => String(s._id) === String(chunk._id));
        if (i === -1) i = sources.push(chunk) - 1;
        return { n: i + 1, chunk };
      });
    },
  };
}
