import { performance } from "perf_hooks";
import { detectAudioFormat } from "../utils/audioFormat.js";
import { transcribeAudio, TranscriptionError } from "../services/aiTranscription.service.js";

// POST /api/v1/ai/transcribe-audio
// multipart/form-data with the recording in "audio". Answers { success, text }.
// What was said is never written to the log, only how the request went.
export const transcribeVoiceInput = async (req, res) => {
  const file = req.file;

  if (!file?.buffer?.length) {
    return res.status(400).json({
      success: false,
      code: "NO_AUDIO",
      message: "No recording was received.",
    });
  }

  const format = detectAudioFormat(file.buffer);
  if (!format) {
    return res.status(415).json({
      success: false,
      code: "UNSUPPORTED_AUDIO",
      message: "This recording format is not supported.",
    });
  }

  // If the browser gives up (Cancel, closed tab), stop the OpenAI call as well
  const abort = new AbortController();
  res.on("close", () => {
    if (!res.writableEnded) abort.abort();
  });

  const userId = req.user?.id || "unknown";
  const size = `${Math.ceil(file.buffer.length / 1024)} KB ${format.ext}`;
  const startTime = performance.now();
  const elapsed = () => `${(performance.now() - startTime).toFixed(0)} ms`;

  try {
    const { text, model, usage } = await transcribeAudio({
      buffer: file.buffer,
      format,
      signal: abort.signal,
    });

    console.log(
      `Voice transcription (${model}) for user ${userId} completed in ${elapsed()}: ${size}, ${text.length} characters`,
      usage ? JSON.stringify(usage) : ""
    );

    if (!text) {
      return res.status(422).json({
        success: false,
        code: "NO_SPEECH",
        message: "No speech was detected. Please try again.",
      });
    }

    return res.status(200).json({ success: true, text });
  } catch (err) {
    // nobody is waiting for an answer any more
    if (abort.signal.aborted) {
      console.log(`Voice transcription for user ${userId} cancelled by the browser after ${elapsed()}: ${size}`);
      return;
    }

    const known = err instanceof TranscriptionError;
    const cause = known ? err.cause : err;
    console.error(
      `Voice transcription for user ${userId} failed after ${elapsed()}: ${size}, ${known ? err.code : "UNEXPECTED"}`,
      cause
        ? {
            status: cause.status,
            code: cause.code,
            message: cause.message,
            requestId: cause.requestID,
          }
        : ""
    );

    return res.status(known ? err.status : 500).json({
      success: false,
      code: known ? err.code : "TRANSCRIPTION_FAILED",
      message: known ? err.message : "Transcription failed. Please try again.",
    });
  }
};
