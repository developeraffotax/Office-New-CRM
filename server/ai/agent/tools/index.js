// ai/agent/tools/index.js — the tool registry. Profiles decide which of these a person gets.
import { knowledgeTools } from "./knowledge.js";
import { datasetTools } from "./datasets.js";
import { crmTools } from "./crm.js";
import { hrTools } from "./hr.js";
import { formTools } from "./forms.js";
import { actionTools } from "./actions.js";
import { attachmentTools } from "./attachments.js";

// Each tool: { name, description, parameters (JSON Schema), execute(input, ctx) }
export const ALL_TOOLS = [
  ...knowledgeTools, // RAG: search_knowledge, list_knowledge_sources
  ...datasetTools, // spreadsheets stored in the knowledge base
  ...crmTools, // people, tasks, jobs, leads, tickets
  ...hrTools, // HR task library
  ...formTools,
  ...attachmentTools,
  ...actionTools(),
];

// find() returns the first match, so a duplicate name would silently hide a tool. Fail at startup instead.
const seen = new Set();
for (const { name } of ALL_TOOLS) {
  if (seen.has(name)) throw new Error(`Duplicate tool name "${name}" in agent/tools/index.js`);
  seen.add(name);
}

export const toolsFor = (names) => (names === "*" ? ALL_TOOLS : ALL_TOOLS.filter((t) => names.includes(t.name)));
