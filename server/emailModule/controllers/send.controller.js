import mongoose from "mongoose";
import { getGmailClient } from "../services/gmail.service.js";
import ticketActivityModel from "../../models/ticketActivityModel.js";
import { saveEmailMessage } from "../utils/saveEmailMessage.js";
import { updateTicketAfterEmail } from "../utils/buildGmailReply.js";
import { buildGmailSend } from "../utils/buildGmailSend.js";
import { saveEmailThread } from "../utils/saveEmailThread.js";
import { logThreadActivity, logThreadEvent } from "../services/threadActivity.service.js";

export async function sendEmail(req, res) {
  try {
    const {
      companyName,

      to,
      cc,
      bcc,
      replyTo,

      subject,
      html,

      attachments,

      jobHolder,

      // Sent when the email is composed from a lead / ticket, so the new
      // thread is linked to it straight away
      leadId,
      ticketId,
    } = req.body;

    if (!to) {
      return res.status(400).json({
        success: false,
        message: "'to' is required",
      });
    }

    if (!subject) {
      return res.status(400).json({
        success: false,
        message: "'subject' is required",
      });
    }

    const userName = req.user.user.name;
    const userId = req.user.user._id;

    const links = {};
    if (leadId && mongoose.Types.ObjectId.isValid(leadId)) links.leadId = leadId;
    if (ticketId && mongoose.Types.ObjectId.isValid(ticketId)) links.ticketId = ticketId;

    // Get Gmail client
    const gmail = await getGmailClient(companyName);

    // Build raw email (new thread, so no threading headers needed)
    const raw = buildGmailSend({
      to,
      cc,
      bcc,
      replyTo,
      subject,
      html,
      attachments,
    });

    // Send email - no threadId, this starts a new thread
    const response = await gmail.users.messages.send({
      userId: "me",
      requestBody: {
        raw,
      },
    });

    // Save message reference
    await saveEmailMessage({
      gmailThreadId: response?.data?.threadId,
      gmailMessageId: response?.data?.id,
      userName,
      companyName,
      sentFrom: links.ticketId ? "CRM-Tickets" : "CRM-Inbox",
      interactionType: "initial",
    });

    // Save thread reference
    const thread = await saveEmailThread({
      threadId: response?.data?.threadId,
      userId,
      companyName,
      subject,
      ...links,
    });

    // Must run after saveEmailThread, the EmailThread has to exist
    await logThreadEvent({
      threadId: response?.data?.threadId,
      companyName,
      action: "thread_created",
      performedBy: userId,
      metadata: { gmailMessageId: response?.data?.id, to, subject },
    });

    // Same timeline entry as linking a lead / ticket from the Inbox
    if (thread && Object.keys(links).length > 0) {
      await logThreadActivity({ _id: thread._id }, links, userId, {
        source: "compose",
      });
    }

    res.status(200).json({
      success: true,
      message: "Email sent successfully",
      data: {
        messageId: response?.data?.id,
        threadId: response?.data?.threadId,
      },
    });
  } catch (error) {
    console.error("Send Mail Controller Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to send email",
      error: error.message,
    });
  }
}
