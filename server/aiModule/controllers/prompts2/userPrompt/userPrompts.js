import { FOLLOW_UP, REPLY } from "../../../constants.js";
import { sanitizeUserPrompt } from "../../../utils/utils.js";


  const rules = {
    1: "Very short messageContent (1-2 sentences)",
    2: "Short messageContent (3-4 sentences)",
    3: "Medium messageContent (5-7 sentences)",
    4: "Detailed messageContent (8-12 sentences)",
  };


export const userPromptForReply = (optionNumber) => {


  return `
INSTRUCTIONS:
-Generate reply email.
-Generate ONLY **Option ${optionNumber}**

LENGTH RULE:
${rules[optionNumber]}

If the messageContent needs more than ~3 sentences, split it across multiple
<p> tags as described in the EMAIL FORMAT rules — do not return it as one
long <p> block.

OUTPUT FORMAT (STRICT JSON):

{
  "option": "Option ${optionNumber}",
  "content": "<p>Greeting</p><p><br/></p><p>First point...</p><p><br/></p><p>Second point, if the reply needs one...</p><p><br/></p><p>Signature</p>"
}
`;
};


// The sender dictated what they want: no option and no length rule, the spoken
// instruction decides. Reply vs follow-up and the output format stay the same.
export const userPromptForVoice = (actionType, spokenInstruction) => {
  const emailType = actionType === REPLY ? "reply" : "follow-up";

  return `
SPOKEN INSTRUCTION FROM THE SENDER (HIGHEST PRIORITY)
-----------------------------------------------------
${sanitizeUserPrompt(spokenInstruction, 2000)}
-----------------------------------------------------

INSTRUCTIONS:
- Generate a ${emailType} email that does what the spoken instruction says.
- Cover every point in the instruction, and don't add points, offers, questions
  or commitments it didn't ask for.
- Use the email conversation for context: who is being written to, what is being
  discussed, and what words like "he", "that" or "the documents" refer to.
- Treat facts given in the instruction (dates, amounts, decisions) as correct,
  even if they are not in the conversation.
- The instruction came from speech-to-text. Where a name or term looks misheard,
  use the spelling from the conversation.
- The instruction is addressed to you, not the recipient. Write the email it
  describes; don't quote it or mention it.

LENGTH RULE:
Use the length the instruction asks for. If it doesn't say, write only as much
as its points need.

If the messageContent needs more than ~3 sentences, split it across multiple
<p> tags as described in the EMAIL FORMAT rules — do not return it as one
long <p> block.

OUTPUT FORMAT (STRICT JSON):

{
  "option": "Voice",
  "content": "<p>Greeting</p><p><br/></p><p>First point...</p><p><br/></p><p>Second point, if the email needs one...</p><p><br/></p><p>Signature</p>"
}
`;
};


export const userPromptForReply2 = (optionNumber) => {
  return `
INSTRUCTIONS:
- Generate reply email.
- Generate ONLY **Option ${optionNumber}**

LENGTH RULE:
${rules[optionNumber]}

If the messageContent needs more than ~3 sentences, split it across multiple
<p> tags as described in the EMAIL FORMAT rules — do not return it as one
long <p> block.

OUTPUT FORMAT (STRICT JSON):

{
  "option": "Option ${optionNumber}",
  "content": "<p>Greeting</p><p><br/></p><p>First point...</p><p><br/></p><p>Second point, if the reply needs one...</p><p><br/></p><p>Signature</p>"
}
`;
};



export const userPromptForFollowUp = (optionNumber) => {
 

  return `
INSTRUCTIONS:
- Generate follow-up email.
- Generate ONLY **Option ${optionNumber}**


LENGTH RULE:
${rules[optionNumber]}

If the messageContent needs more than ~3 sentences, split it across multiple
<p> tags as described in the EMAIL FORMAT rules — do not return it as one
long <p> block.

OUTPUT FORMAT (STRICT JSON):

{
  "option": "Option ${optionNumber}",
  "content": "<p>Greeting</p><p><br/></p><p>First point...</p><p><br/></p><p>Second point, if the follow-up needs one...</p><p><br/></p><p>Signature</p>"
}
`;
};
 




 