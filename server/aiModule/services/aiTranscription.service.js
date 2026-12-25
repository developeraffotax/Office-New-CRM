// services/aiTranscription.service.js
// Speech-to-text for dictated instructions, through OpenAI's transcription API.
import OpenAI, { toFile } from "openai";

const DEFAULT_MODEL = "gpt-transcribe";
const DEFAULT_KEYWORDS = ["Affotax"];
const DEFAULT_TIMEOUT_MS = 45 * 1000;

// A comma separated env value as a clean list
const list = (value) =>
  String(value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

// Read on every call, so the values are right whenever .env gets loaded.
//   OPENAI_TRANSCRIBE_MODEL      model id (default gpt-transcribe)
//   OPENAI_TRANSCRIBE_LANGUAGES  languages people dictate in, e.g. "en" or "en,ur".
//                                Leave unset to let the model detect the language.
//   OPENAI_TRANSCRIBE_KEYWORDS   names and terms to spell correctly, e.g. "Affotax,HMRC"
//   OPENAI_TRANSCRIBE_TIMEOUT_MS time allowed for one attempt
export const getTranscriptionConfig = () => {
  const env = process.env;
  const keywords =
    env.OPENAI_TRANSCRIBE_KEYWORDS === undefined
      ? DEFAULT_KEYWORDS
      : list(env.OPENAI_TRANSCRIBE_KEYWORDS);

  return {
    model: env.OPENAI_TRANSCRIBE_MODEL?.trim() || DEFAULT_MODEL,
    languages: list(env.OPENAI_TRANSCRIBE_LANGUAGES).map((code) => code.toLowerCase()),
    // the API rejects the whole request when a keyword holds one of these characters
    keywords: keywords.filter((keyword) => !/[<>\r\n]/.test(keyword)),
    timeoutMs: Number(env.OPENAI_TRANSCRIBE_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS,
  };
};

// The models that shut down on 26 February 2027 take one `language` and no `keywords`
const isLegacyModel = (model) => /^(whisper-|gpt-4o-)/.test(model);

// An error that is safe to show to the person who was dictating
export class TranscriptionError extends Error {
  constructor(message, { status = 502, code = "TRANSCRIPTION_FAILED", cause } = {}) {
    super(message, { cause });
    this.name = "TranscriptionError";
    this.status = status;
    this.code = code;
  }
}

let client;
// Created on first use, so loading this file never needs the API key
const getClient = () => {
  if (!process.env.OPENAI_API_KEY) {
    throw new TranscriptionError("Voice input is not set up on the server.", {
      status: 503,
      code: "NOT_CONFIGURED",
    });
  }
  client ??= new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  return client;
};

// Turns whatever OpenAI threw into a message and status for the browser.
// The original error stays on `cause` for the server log.
const toTranscriptionError = (err) => {
  if (err instanceof TranscriptionError) return err;

  if (err instanceof OpenAI.APIUserAbortError) {
    return new TranscriptionError("Voice input was cancelled.", {
      status: 499,
      code: "CANCELLED",
      cause: err,
    });
  }
  if (err instanceof OpenAI.APIConnectionTimeoutError) {
    return new TranscriptionError("Transcription took too long. Please try again.", {
      status: 504,
      code: "PROVIDER_TIMEOUT",
      cause: err,
    });
  }
  if (err instanceof OpenAI.APIConnectionError) {
    return new TranscriptionError(
      "The transcription service could not be reached. Please try again.",
      { status: 502, code: "PROVIDER_UNREACHABLE", cause: err }
    );
  }
  if (err instanceof OpenAI.RateLimitError) {
    return new TranscriptionError(
      "The transcription service is busy. Please try again in a moment.",
      { status: 503, code: "PROVIDER_BUSY", cause: err }
    );
  }
  if (err instanceof OpenAI.BadRequestError) {
    // a recording too short to hold any speech is not worth an error of its own
    if (/too short/i.test(err.message || "")) {
      return new TranscriptionError("No speech was detected. Please try again.", {
        status: 422,
        code: "NO_SPEECH",
        cause: err,
      });
    }
    return new TranscriptionError("That recording could not be read. Please record it again.", {
      status: 422,
      code: "UNREADABLE_AUDIO",
      cause: err,
    });
  }
  if (
    err instanceof OpenAI.AuthenticationError ||
    err instanceof OpenAI.PermissionDeniedError ||
    err instanceof OpenAI.NotFoundError
  ) {
    // wrong key, no access to the model or a wrong model id: ours to fix, not the user's
    return new TranscriptionError("Voice input is not available right now.", {
      status: 503,
      code: "NOT_CONFIGURED",
      cause: err,
    });
  }
  return new TranscriptionError("Transcription failed. Please try again.", {
    status: 502,
    code: "TRANSCRIPTION_FAILED",
    cause: err,
  });
};

/**
 * Transcribes one recording.
 *
 * @param {object} input
 * @param {Buffer} input.buffer  the audio file
 * @param {{ ext: string, mime: string }} input.format  from detectAudioFormat
 * @param {AbortSignal} [input.signal]  aborts the call, e.g. when the browser gave up
 * @returns {Promise<{ text: string, model: string, usage: object | null }>}
 *          `text` is empty when the model heard no speech
 * @throws {TranscriptionError}
 */
export async function transcribeAudio({ buffer, format, signal }) {
  const { model, languages, keywords, timeoutMs } = getTranscriptionConfig();

  const hints = isLegacyModel(model)
    ? {
        ...(languages.length && { language: languages[0] }),
        ...(keywords.length && { prompt: keywords.join(", ") }),
      }
    : {
        ...(languages.length && { languages }),
        ...(keywords.length && { keywords }),
      };

  try {
    // OpenAI works out the audio format from the file name, so it comes from
    // what the bytes really are and never from the browser
    const file = await toFile(buffer, `dictation.${format.ext}`, { type: format.mime });

    const result = await getClient().audio.transcriptions.create(
      { file, model, response_format: "json", ...hints },
      { signal, timeout: timeoutMs, maxRetries: 1 }
    );

    return {
      text: String(result?.text ?? "").replace(/\s+/g, " ").trim(),
      model,
      usage: result?.usage ?? null,
    };
  } catch (err) {
    throw toTranscriptionError(err);
  }
}
