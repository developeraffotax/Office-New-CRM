import { REPLY } from "../../../constants.js";
import { actionPrompts } from "./actionPrompt.js";
import { baseSystemPrompt } from "./systemPrompts.js";

export const createSystemPrompt = (
  actionType,
  projectContext = "",
  hasCustomInstructions = false,
  isVoice = false,
  addedSignature = "" // plain text of a signature the system attaches under the email
) => {
  const actionPrompt =
    actionType === REPLY ? actionPrompts.reply : actionPrompts.followUp;

  const customRule = isVoice
    ? "The sender's SPOKEN INSTRUCTION given at the end of this conversation — it decides what the email says, its tone and its length, and overrides every default and the project context above."
    : hasCustomInstructions
      ? "The sender's custom instructions given later in this conversation — these override the tone/style/length defaults above."
      : "The tone/style/length defaults above.";

  const signatureRule = addedSignature
    ? `
SIGNATURE (ADDED AUTOMATICALLY)
-------------------------------
The signature between the markers below is attached under your email after you finish.
It takes the place of {{Signature}} in the EMAIL FORMAT and of any EMAIL SIGNATURE above.
- Do not write a signature yourself: no sender name, job title, company name or contact details.
- Do not repeat or mention anything from it.
- If it does not already start with a closing line (such as "Kind regards"), end your email
  with one short closing line in its own <p>. Otherwise end with your last content paragraph.

<<<SIGNATURE
${addedSignature}
SIGNATURE>>>
`
    : "";

  return `
${baseSystemPrompt}

${projectContext}

${actionPrompt}
${signatureRule}
PRIORITY ORDER
--------------
1. The OUTPUT FORMAT rules below — always.
2. ${customRule}
3. Project context and company defaults above.

IMPORTANT
---------
Return only the requested format.
`;
};