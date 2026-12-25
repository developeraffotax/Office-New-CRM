// Receives one voice recording in the "audio" field of a multipart request.
// The recording stays in memory and is gone when the request ends: it is never
// written to disk.
import multer from "multer";

// A 3 minute recording from the browser is about 1 MB. OpenAI's own limit is 25 MB.
export const MAX_AUDIO_BYTES = 10 * 1024 * 1024;

// Browsers label a recording audio/webm, audio/mp4 or audio/ogg; some label the
// same containers as video. What the file really is gets checked from its bytes
// in the controller, this only turns away obviously wrong uploads early.
const ACCEPTED_TYPE = /^(audio\/|video\/(webm|mp4)$)/;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_AUDIO_BYTES, files: 1, fields: 5, parts: 6 },
  fileFilter: (_req, file, cb) => {
    const type = String(file.mimetype || "").split(";")[0].trim().toLowerCase();
    if (ACCEPTED_TYPE.test(type)) return cb(null, true);

    const error = new Error("Unsupported recording type");
    error.code = "UNSUPPORTED_AUDIO";
    cb(error);
  },
}).single("audio");

export const uploadAudio = (req, res, next) =>
  upload(req, res, (err) => {
    if (!err) return next();

    if (err.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({
        success: false,
        code: "AUDIO_TOO_LARGE",
        message: "That recording is too long. Please record a shorter one.",
      });
    }
    if (err.code === "UNSUPPORTED_AUDIO") {
      return res.status(415).json({
        success: false,
        code: "UNSUPPORTED_AUDIO",
        message: "This recording format is not supported.",
      });
    }
    return res.status(400).json({
      success: false,
      code: "INVALID_UPLOAD",
      message: "The recording could not be uploaded. Please try again.",
    });
  });
