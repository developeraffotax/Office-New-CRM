// utils/parseEmailDraft.js
// The prompts ask the model for { "option": "...", "content": "<p>...</p>" }. Now and then it
// wraps that in a code fence, puts a sentence around it, or returns the email HTML with no JSON
// at all. Returns { option, content }, or throws when there is no draft that is safe to use.

const stripFence = (text) =>
  text
    .replace(/^```[a-z]*\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();

const asDraft = (text) => {
  try {
    const parsed = JSON.parse(text);
    return typeof parsed?.content === "string" && parsed.content.trim() ? parsed : null;
  } catch {
    return null;
  }
};

export function parseEmailDraft(raw, finishReason = "") {
  const text = stripFence(String(raw ?? "").trim());
  const cutOff = finishReason === "length"; // the model hit its token limit mid-answer

  const draft =
    asDraft(text) || asDraft(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
  if (draft) return draft;

  // The email body on its own, in the <p>...</p> layout the prompt asks for. Anything else
  // (an apology, a question back, half an answer) must never go out as an email.
  if (!cutOff && /^<p[\s>]/i.test(text) && /<\/p>$/i.test(text)) {
    return { option: "", content: text };
  }

  if (cutOff) throw new Error("The AI ran out of space before finishing the draft");
  throw new Error(text ? "The AI did not return an email draft" : "The AI returned an empty draft");
}
