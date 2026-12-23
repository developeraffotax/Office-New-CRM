import EmailMessage from "../models/EmailMessage.js";
import EmailThread from "../models/EmailThread.js";

export const saveEmailMessage = async ({
  gmailThreadId,
  gmailMessageId,
  userName,
  companyName,
  sentFrom,
  interactionType,
  onBehalfOf, // AI sends: name of the user who created the automation
}) => {
  try {
    await EmailMessage.create({
      gmailThreadId,
      gmailMessageId,
      senderName: userName,
      ...(onBehalfOf ? { onBehalfOf } : {}),
      companyName,
      sentFrom,
      interactionType
    });
  } catch (error) {
    console.error("Error saving email message:", error.message);
  }
};
