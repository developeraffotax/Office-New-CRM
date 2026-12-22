
import EmailThread from "../models/EmailThread.js";

export const saveEmailThread = async ({
  threadId,
  userId,
  companyName,
  subject,
  leadId,
  ticketId,
}) => {
  // Only set when the email is composed from a lead or a ticket
  const links = {};
  if (leadId) links.leadId = leadId;
  if (ticketId) links.ticketId = ticketId;

  try {
    return await EmailThread.create({
      threadId,
      userId,
      companyName,
      ...(subject ? { subject } : {}),
      ...links,
    });
  } catch (error) {
    // The Gmail webhook can save the thread before we do, so the create hits
    // the unique index. The thread still has to be linked to its lead / ticket.
    if (error?.code === 11000 && Object.keys(links).length > 0) {
      try {
        return await EmailThread.findOneAndUpdate(
          { companyName, threadId },
          { $set: links },
          { new: true },
        );
      } catch (linkError) {
        console.error("Error linking email thread:", linkError.message);
        return null;
      }
    }

    console.error("Error saving email thread:", error.message);
    return null;
  }
};
