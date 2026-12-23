// services/aiEmail.service.js
import OpenAI from "openai";
import { buildEmailContext, getActionType } from "../utils/utils.js";
import { createSystemPrompt } from "../controllers/prompts2/systemPrompt/createSystemPrompt.js";
import { createUserPrompt } from "../controllers/prompts2/userPrompt/createUserPrompt.js";
import aiProject from "../models/aiProject.js";
import { buildProjectContext } from "../utils/buildProjectContext.js";
import { parseEmailDraft } from "../utils/parseEmailDraft.js";

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

export async function generateEmailDraft({
  messages,
  companyName,
  projectId,
  customInstructions = "",
  optionNumber = 1,
  voiceMode = false, // spoken instruction drives the email; optionNumber length rules are skipped
}) {
  const contextMessages = buildEmailContext(messages);
  const actionType = getActionType(messages);
  const hasCustomInstructions = !!customInstructions?.trim();
  const isVoice = voiceMode && hasCustomInstructions;

    const project =
    (projectId && (await aiProject.findById(projectId).lean())) || {
      companyName,
      aiConfig: { tone: "professional", instructions: "", signature: "", language: "English" },
    };

  const systemPrompt = createSystemPrompt(
    actionType,
    buildProjectContext(project),
    hasCustomInstructions,
    isVoice,
  );
  const userPrompt = createUserPrompt(contextMessages, actionType, optionNumber, customInstructions, isVoice);

  const completion = await openai.chat.completions.create({
    model: "gpt-5.6-luna",
    max_completion_tokens: isVoice ? 2000 : 800, // voice has no length rule, so leave room for long emails
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
  });

  // console.log("OpenAI response:", completion.choices[0].message.content);

  // throws when the answer holds no usable draft, so nothing half-written is ever sent
  const choice = completion.choices?.[0];
  return parseEmailDraft(choice?.message?.content, choice?.finish_reason);
}