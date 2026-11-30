// ai/agent/tools/knowledge.js — the RAG tools: search the knowledge base, and browse what is in it.
// Access control is the same as everywhere else: chunks are filtered by role INSIDE the database query (rag/retrieve.js),
// and products by allowedRoles here. Read-only.
import mongoose from "mongoose";
import { retrieve } from "../../rag/retrieve.js";
import { KbProject, KbProduct, KbDocument } from "../../models/kb.models.js";
import { isAdminRole } from "../../config.js";
import { ToolError } from "../toolkit.js";

const checkId = (name, value) => {
  if (value && !mongoose.isValidObjectId(value)) throw new ToolError(`Invalid ${name}. Get ids from list_knowledge_sources or from earlier search results.`);
  return value || undefined;
};

// Empty allowedRoles on a product means "everyone". Admins see everything.
const productAccess = (user) => (isAdminRole(user.role) ? {} : { $or: [{ allowedRoles: { $size: 0 } }, { allowedRoles: user.role }] });

const clip = (s, n) => (typeof s === "string" && s.length > n ? `${s.slice(0, n)}…` : s);

export const knowledgeTools = [
  {
    name: "search_knowledge",
    description:
      "Search the company knowledge base (documents, policies, product descriptions, and the text of the Google Docs linked from HR tasks) by meaning and keywords. " +
      "Use it when the passages already provided do not answer the question, or to look up another topic. " +
      "To search only part of it, pass a productId / projectId from list_knowledge_sources. Not for spreadsheet data (use the dataset tools).",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "What to look for, in natural language." },
        productId: { type: "string", description: "Optional: only search one product (id from list_knowledge_sources or earlier results)." },
        projectId: { type: "string", description: "Optional: only search one project (id from list_knowledge_sources or earlier results)." },
      },
      required: ["query"],
    },
    async execute({ query, productId, projectId }, ctx) {
      const product = checkId("productId", productId) || ctx.scope?.productId;
      const project = checkId("projectId", projectId) || ctx.scope?.projectId;
      const chunks = await retrieve({ query, user: ctx.user, productId: product, projectId: project, topK: 5 });
      return ctx.addSources(chunks).map(({ n, chunk }) => ({
        n, // cite as [n]
        source: `${chunk.source?.project} > ${chunk.source?.product} > ${chunk.source?.file}`,
        projectId: chunk.projectId ? String(chunk.projectId) : undefined,
        productId: chunk.productId ? String(chunk.productId) : undefined,
        documentId: chunk.documentId ? String(chunk.documentId) : undefined,
        text: chunk.text.slice(0, 1800),
      }));
    },
  },

  {
    name: "list_knowledge_sources",
    description:
      "Browse what the knowledge base contains. With no arguments: every project and its products. With projectId: that project's products with document counts. " +
      "With productId: the documents in that product (file name, kind, status, chunk or row count). " +
      "Use it to find a projectId / productId to narrow search_knowledge, or to check whether a document is there. Spreadsheets are datasets: use list_datasets for their data.",
    parameters: {
      type: "object",
      properties: {
        projectId: { type: "string", description: "Optional: list the products of this project." },
        productId: { type: "string", description: "Optional: list the documents of this product." },
      },
    },
    async execute({ projectId, productId }, ctx) {
      checkId("projectId", projectId);
      checkId("productId", productId);
      const access = productAccess(ctx.user);

      // One product: its documents.
      if (productId) {
        const product = await KbProduct.findOne({ _id: productId, ...access }).select("name projectId description").lean();
        if (!product) throw new ToolError("Product not found, or you don't have access to it.");
        const docs = await KbDocument.find({ productId })
          .sort({ filename: 1 })
          .limit(100)
          .select("filename kind isDataset status chunkCount rowCount updatedAt")
          .lean();
        const total = await KbDocument.countDocuments({ productId });
        return {
          product: { id: String(product._id), name: product.name, projectId: String(product.projectId), description: clip(product.description, 300) || null },
          totalDocuments: total,
          documents: docs.map((d) => ({
            id: String(d._id),
            file: d.filename,
            kind: d.kind, // "external" = synced from outside, e.g. HR Google Docs
            spreadsheet: d.isDataset || undefined,
            status: d.status,
            chunks: d.isDataset ? undefined : d.chunkCount,
            rows: d.isDataset ? d.rowCount : undefined,
            updatedAt: d.updatedAt,
          })),
        };
      }

      const productFilter = { ...access, ...(projectId ? { projectId } : {}) };
      const [projects, products, docCounts] = await Promise.all([
        KbProject.find(projectId ? { _id: projectId } : {}).sort({ name: 1 }).limit(50).select("name description").lean(),
        KbProduct.find(productFilter).sort({ name: 1 }).limit(300).select("name projectId").lean(),
        KbDocument.aggregate([{ $group: { _id: "$productId", n: { $sum: 1 } } }]),
      ]);
      if (projectId && !projects.length) throw new ToolError("Project not found.");
      const docsBy = new Map(docCounts.map((c) => [String(c._id), c.n]));
      return {
        projects: projects.map((p) => ({
          id: String(p._id),
          name: p.name,
          description: clip(p.description, 200) || null,
          products: products
            .filter((x) => String(x.projectId) === String(p._id))
            .map((x) => ({ id: String(x._id), name: x.name, documents: docsBy.get(String(x._id)) || 0 })),
        })),
      };
    },
  },
];
