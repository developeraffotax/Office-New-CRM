

import express from "express";
import AiProjectRoutes from "./aiProject.routes.js" 
import { requiredSignIn } from "../../middlewares/authMiddleware.js";
import { generateEmailReplies, generateEmailSummary,  } from "../controllers/ai.controller.js";
import { transcribeVoiceInput } from "../controllers/aiTranscription.controller.js";
import { uploadAudio } from "../middlewares/audioUpload.js";
import { aiPerMinuteLimiter, aiTranscriptionLimiter } from "../../utils/rateLimiter.js";


const router = express.Router();

// POST /api/v1/ai/generate-email-reply
router.post("/generate-email-replies", aiPerMinuteLimiter, requiredSignIn,  generateEmailReplies);



router.get("/generate-email-summary", aiPerMinuteLimiter, requiredSignIn,  generateEmailSummary);

// POST /api/v1/ai/transcribe-audio  (voice input: a recording in, its text out)
// Sign-in and the limit come first, so a recording is only read for a signed-in user within the limit.
router.post("/transcribe-audio", requiredSignIn, aiTranscriptionLimiter, uploadAudio, transcribeVoiceInput);





router.use("/project", requiredSignIn, AiProjectRoutes); 

export default router;
