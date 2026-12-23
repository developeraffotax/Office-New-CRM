

import express from "express";
import { isAdmin, requiredSignIn } from "../../middlewares/authMiddleware.js";
import {    bulkUpdateThreadMetadata, deleteThread, getMailbox, getMailboxUserCounts, getSentItems, getThread, getThreadMessageUsers, getUnreadCounts, markThreadAsRead, markThreadAsUnread, toggleStarredThread, updateThreadMetadata, updateThreadMetadataViaThreadId } from "../controllers/email.controller.js";
import { reply } from "../controllers/reply.controller.js";
import { forward } from "../controllers/forward.controller.js";
import { sendEmail } from "../controllers/send.controller.js";
import { getFollowUp, listFollowUps, setFollowUpStatus, upsertFollowUp } from "../controllers/followUp.controller.js";
import { approvePending, listPending, pendingCount, rejectPending,  } from "../controllers/autoEmailApproval.controller.js";
 
 
 

const router = express.Router();

 
router.get("/get-mailbox", requiredSignIn,   getMailbox);


router.get("/get-thread/:threadId", requiredSignIn,   getThread);


router.get("/get-sent", requiredSignIn,   getSentItems);


 
router.put("/update-thread/:id", requiredSignIn,    updateThreadMetadata);
router.put("/update-thread-via-thread-id/:threadId", requiredSignIn,    updateThreadMetadataViaThreadId);
router.patch("/bulk-update-thread", requiredSignIn,    bulkUpdateThreadMetadata);






router.post("/send", requiredSignIn,  sendEmail);

router.post("/reply", requiredSignIn,  reply);

router.post("/forward", requiredSignIn,  forward);


router.patch("/mark-as-read/:threadId", requiredSignIn,  markThreadAsRead);
router.patch("/mark-as-unread/:threadId", requiredSignIn,  markThreadAsUnread);
router.delete("/delete/:threadId", requiredSignIn,  isAdmin,   deleteThread);

router.patch("/star/:threadId", requiredSignIn,     toggleStarredThread);
 




router.get("/unread-counts", requiredSignIn,   getUnreadCounts);

router.get("/mailbox-user-counts", requiredSignIn, getMailboxUserCounts);





router.get("/thread-message-users", requiredSignIn, getThreadMessageUsers);







router.get("/followups", requiredSignIn, getFollowUp);
router.post("/followups", requiredSignIn, upsertFollowUp);
router.post("/followups/status", requiredSignIn, setFollowUpStatus);
router.get("/followups/all", requiredSignIn, listFollowUps); // admin panel (the controller checks the role)

router.get("/auto-emails/pending", requiredSignIn, listPending);
router.post("/auto-emails/:id/approve", requiredSignIn, approvePending);
router.post("/auto-emails/:id/reject", requiredSignIn, rejectPending);
router.get("/auto-emails/pending-count", requiredSignIn, pendingCount);


export default router;
