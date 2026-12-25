import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";

// Voice input, the way ChatGPT does it: record the microphone, show the sound
// level while recording, and when the user is done send the recording to the
// server, which transcribes it with OpenAI. Nothing is transcribed in the
// browser, so it behaves the same in Chrome, Edge, Firefox and Safari.

const TRANSCRIBE_URL = `${process.env.REACT_APP_API_URL}/api/v1/ai/transcribe-audio`;

export const DICTATION = {
  IDLE: "idle",
  REQUESTING: "requesting", // waiting for the microphone (permission prompt)
  RECORDING: "recording",
  TRANSCRIBING: "transcribing",
  FAILED: "failed", // the recording is kept, so it can be sent again
};

export const DICTATION_MAX_SECONDS = 3 * 60; // the mic is never left on longer than this

const MIN_DURATION_MS = 400; // shorter than this is a slip of the finger
const UPLOAD_TIMEOUT_MS = 2 * 60 * 1000;
const LEVEL_INTERVAL_MS = 80; // how often the sound level is measured
const LEVEL_HISTORY = 400; // measurements kept for the waveform
const SPEECH_LEVEL = 0.005; // louder than this counts as someone speaking (kept low on purpose)
const SPEECH_MIN_SAMPLES = 2;
const RECORDER_BITS_PER_SECOND = 32000; // plenty for speech: 3 minutes is about 0.7 MB

// First one the browser can record wins. Chrome, Edge and Firefox record WebM, Safari MP4.
const RECORDER_TYPES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4",
  "audio/ogg;codecs=opus",
];

const NO_SPEECH_MESSAGE = "No speech was detected. Please try again.";

export const isDictationSupported = () =>
  typeof navigator !== "undefined" &&
  !!navigator.mediaDevices?.getUserMedia &&
  typeof window.MediaRecorder === "function";

const pickRecorderType = () =>
  RECORDER_TYPES.find((type) => window.MediaRecorder.isTypeSupported?.(type)) || "";

const fileExtension = (mimeType) => {
  if (mimeType.includes("mp4")) return "mp4";
  if (mimeType.includes("ogg")) return "ogg";
  return "webm";
};

const microphoneErrorMessage = (error) => {
  switch (error?.name) {
    case "NotAllowedError":
    case "SecurityError":
      return "Microphone access is blocked. Allow it in your browser's site settings to use voice input.";
    case "NotFoundError":
    case "OverconstrainedError":
      return "No microphone was found.";
    case "NotReadableError":
    case "AbortError":
      return "Your microphone could not be started. Another app may be using it.";
    default:
      return "Could not start voice input. Please try again.";
  }
};

// Worth sending the same recording again: the network or the service let us down
const isRetryable = (error) => {
  const status = error?.response?.status;
  return !status || status === 408 || status === 429 || status >= 500;
};

const uploadErrorMessage = (error) => {
  const status = error?.response?.status;
  const serverMessage = error?.response?.data?.message;

  if (status === 401) return "Your session has expired. Please sign in again.";
  if (status === 413) return "That recording is too long. Please record a shorter one.";
  if (typeof serverMessage === "string" && serverMessage) return serverMessage;
  if (status === 429) return "Too many voice requests. Please wait a minute and try again.";
  if (error?.code === "ECONNABORTED" || error?.code === "ETIMEDOUT") {
    return "Transcription took too long. Please try again.";
  }
  if (!status) return "Could not reach the server. Check your connection and try again.";
  return "Transcription failed. Please try again.";
};

/**
 * @param {object} options
 * @param {(text: string) => void} options.onTranscript  called once with the transcribed text
 * @param {(message: string) => void} [options.onError]  called with a message to show the user
 */
export default function useVoiceDictation({ onTranscript, onError } = {}) {
  const [status, setStatusState] = useState(DICTATION.IDLE);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [error, setError] = useState("");

  // Everything one recording owns (stream, recorder, timers, upload) lives on a
  // session object. Cancelling drops the session, and late callbacks from a
  // dropped session see that it is no longer the current one and do nothing.
  const sessionRef = useRef(null);
  const statusRef = useRef(DICTATION.IDLE);
  const levelsRef = useRef([]); // sound levels 0..1, oldest first, read by the waveform
  const callbacksRef = useRef({});
  callbacksRef.current = { onTranscript, onError };

  const setStatus = useCallback((next) => {
    statusRef.current = next;
    setStatusState(next);
  }, []);

  const notifyError = useCallback((message) => {
    callbacksRef.current.onError?.(message);
  }, []);

  const releaseMicrophone = useCallback((session) => {
    clearInterval(session.levelTimer);
    clearTimeout(session.maxTimer);
    session.stream?.getTracks().forEach((track) => track.stop());
    session.stream = null;
    session.audioContext?.close?.().catch(() => {});
    session.audioContext = null;
  }, []);

  // Drops the session without using its recording
  const endSession = useCallback(
    (session) => {
      if (!session) return;
      if (sessionRef.current === session) sessionRef.current = null;
      releaseMicrophone(session);
      session.upload?.abort();
      try {
        if (session.recorder && session.recorder.state !== "inactive") {
          session.recorder.stop();
        }
      } catch {
        // the recorder had already stopped
      }
    },
    [releaseMicrophone]
  );

  const upload = useCallback(
    async (session) => {
      const { blob, durationMs } = session.recording;
      const controller = new AbortController();
      session.upload = controller;
      setError("");
      setStatus(DICTATION.TRANSCRIBING);

      const form = new FormData();
      form.append("audio", blob, `dictation.${fileExtension(blob.type)}`);
      form.append("durationMs", String(Math.round(durationMs)));

      try {
        const { data } = await axios.post(TRANSCRIBE_URL, form, {
          signal: controller.signal,
          timeout: UPLOAD_TIMEOUT_MS,
        });
        if (sessionRef.current !== session) return;

        const text = String(data?.text || "").trim();
        sessionRef.current = null;
        setStatus(DICTATION.IDLE);
        if (text) callbacksRef.current.onTranscript?.(text);
        else notifyError(NO_SPEECH_MESSAGE);
      } catch (err) {
        if (sessionRef.current !== session || axios.isCancel(err)) return;

        if (isRetryable(err)) {
          // keep the recording, so the user does not have to say it all again
          setError(uploadErrorMessage(err));
          setStatus(DICTATION.FAILED);
          return;
        }
        sessionRef.current = null;
        setStatus(DICTATION.IDLE);
        notifyError(uploadErrorMessage(err));
      }
    },
    [notifyError, setStatus]
  );

  // Measures the sound level for the waveform, and notes whether anyone spoke
  const startMeter = useCallback((session) => {
    let readLevel = null;
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      const audioContext = new AudioContextClass();
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 2048;
      audioContext.createMediaStreamSource(session.stream).connect(analyser);
      audioContext.resume?.().catch(() => {});
      session.audioContext = audioContext;

      const samples = new Float32Array(analyser.fftSize);
      readLevel = () => {
        if (audioContext.state !== "running") return null;
        analyser.getFloatTimeDomainData(samples);
        let sum = 0;
        for (let i = 0; i < samples.length; i += 1) sum += samples[i] * samples[i];
        return Math.sqrt(sum / samples.length);
      };
    } catch {
      // No meter on this browser: recording still works, the waveform stays flat
    }

    session.levelTimer = setInterval(() => {
      const seconds = Math.floor((Date.now() - session.startedAt) / 1000);
      setElapsedSeconds((previous) => (previous === seconds ? previous : seconds));

      const level = readLevel?.();
      if (level === null || level === undefined) return;

      session.meterWorked = true;
      if (level >= SPEECH_LEVEL) session.speechSamples += 1;

      const levels = levelsRef.current;
      levels.push(level);
      if (levels.length > LEVEL_HISTORY) levels.shift();
    }, LEVEL_INTERVAL_MS);
  }, []);

  // Finishes the recording. The recorder's onstop then sends it for transcription.
  const stop = useCallback(() => {
    const session = sessionRef.current;
    if (!session || statusRef.current !== DICTATION.RECORDING) return;

    session.durationMs = Date.now() - session.startedAt;
    clearInterval(session.levelTimer);
    clearTimeout(session.maxTimer);
    setStatus(DICTATION.TRANSCRIBING);

    try {
      session.recorder.stop();
    } catch {
      endSession(session);
      setStatus(DICTATION.IDLE);
      notifyError("Voice input failed. Please try again.");
    }
  }, [endSession, notifyError, setStatus]);

  const start = useCallback(async () => {
    if (statusRef.current !== DICTATION.IDLE && statusRef.current !== DICTATION.FAILED) {
      return;
    }
    if (!isDictationSupported()) {
      notifyError(
        window.isSecureContext === false
          ? "Voice input needs a secure (https) connection."
          : "Voice input is not supported in this browser."
      );
      return;
    }

    endSession(sessionRef.current); // a failed recording that was never sent again
    const session = { chunks: [], speechSamples: 0, meterWorked: false };
    sessionRef.current = session;
    levelsRef.current = [];
    setError("");
    setElapsedSeconds(0);
    setStatus(DICTATION.REQUESTING);

    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch (err) {
      if (sessionRef.current !== session) return;
      sessionRef.current = null;
      setStatus(DICTATION.IDLE);
      notifyError(microphoneErrorMessage(err));
      return;
    }

    // Cancelled while the browser was still asking for permission
    if (sessionRef.current !== session) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    session.stream = stream;

    let recorder;
    try {
      const mimeType = pickRecorderType();
      recorder = new window.MediaRecorder(stream, {
        ...(mimeType && { mimeType }),
        audioBitsPerSecond: RECORDER_BITS_PER_SECOND,
      });
    } catch {
      endSession(session);
      setStatus(DICTATION.IDLE);
      notifyError("Voice input could not be started on this device.");
      return;
    }
    session.recorder = recorder;

    recorder.ondataavailable = (event) => {
      if (event.data?.size) session.chunks.push(event.data);
    };

    recorder.onerror = () => {
      if (sessionRef.current !== session) return;
      endSession(session);
      setStatus(DICTATION.IDLE);
      notifyError("Voice input failed. Please try again.");
    };

    // Runs after stop(), and also when the microphone goes away on its own
    // (unplugged, permission taken back): what was said so far is still used.
    recorder.onstop = () => {
      if (sessionRef.current !== session) return;

      const durationMs = session.durationMs ?? Date.now() - session.startedAt;
      releaseMicrophone(session);

      const type = (recorder.mimeType || session.chunks[0]?.type || "audio/webm").split(";")[0];
      const blob = new Blob(session.chunks, { type });
      session.chunks = [];

      // When the meter ran and never heard a voice, there is nothing to send
      const silent = session.meterWorked && session.speechSamples < SPEECH_MIN_SAMPLES;
      if (!blob.size || durationMs < MIN_DURATION_MS || silent) {
        sessionRef.current = null;
        setStatus(DICTATION.IDLE);
        notifyError(NO_SPEECH_MESSAGE);
        return;
      }

      session.recording = { blob, durationMs };
      upload(session);
    };

    try {
      recorder.start();
    } catch {
      endSession(session);
      setStatus(DICTATION.IDLE);
      notifyError("Voice input could not be started on this device.");
      return;
    }

    session.startedAt = Date.now();
    session.maxTimer = setTimeout(stop, DICTATION_MAX_SECONDS * 1000);
    startMeter(session);
    setStatus(DICTATION.RECORDING);
  }, [endSession, notifyError, releaseMicrophone, setStatus, startMeter, stop, upload]);

  // Throws the recording away, at any stage
  const cancel = useCallback(() => {
    endSession(sessionRef.current);
    if (statusRef.current !== DICTATION.IDLE) setStatus(DICTATION.IDLE);
    setError("");
  }, [endSession, setStatus]);

  // Sends the kept recording again after a failed attempt
  const retry = useCallback(() => {
    const session = sessionRef.current;
    if (statusRef.current !== DICTATION.FAILED || !session?.recording) return;
    upload(session);
  }, [upload]);

  // Leaving the screen turns the microphone off and drops any upload
  useEffect(() => () => endSession(sessionRef.current), [endSession]);

  return {
    status,
    error,
    elapsedSeconds,
    levelsRef,
    start,
    stop,
    cancel,
    retry,
  };
}
