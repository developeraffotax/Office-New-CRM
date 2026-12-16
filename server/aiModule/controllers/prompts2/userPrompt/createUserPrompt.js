import { REPLY } from "../../../constants.js";
import { buildUserCustomizationBlock } from "../../../utils/utils.js";
import { userPromptForFollowUp, userPromptForReply, userPromptForVoice } from "./userPrompts.js";

export const createUserPrompt = (
  contextMessages,
  actionType,
  optionNumber = "1",
  customInstructions = "",
  isVoice = false
) => `
EMAIL CONVERSATION (READ FOR CONTEXT ONLY):
---------------------------------------
${contextMessages}
---------------------------------------
${isVoice
  ? userPromptForVoice(actionType, customInstructions)
  : `${buildUserCustomizationBlock(customInstructions)}
${actionType === REPLY
  ? userPromptForReply(optionNumber)
  : userPromptForFollowUp(optionNumber)
}`}
`;