import { useEffect, useRef } from "react";
import { HiArrowPath, HiCheck, HiXMark } from "react-icons/hi2";
import { DICTATION, DICTATION_MAX_SECONDS } from "./useVoiceDictation";

// The recording bar shown in place of the text box while voice input is in use:
// a live waveform, the time, Cancel (x) and Done (tick). After Done it shows
// that the recording is being transcribed, and offers Retry if that fails.

const BAR_WIDTH = 2;
const BAR_STEP = 4; // bar plus the gap after it
const WARNING_SECONDS = 15; // the time turns red this long before the limit

const formatTime = (seconds) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

// Quiet speech should still move the bars, so the scale is not linear
const barHeight = (level, maxHeight) =>
  Math.max(BAR_WIDTH, Math.min(1, Math.sqrt(level / 0.3)) * maxHeight);

function Waveform({ levelsRef, live }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext?.("2d");
    if (!context) return undefined;

    let frame;
    const draw = () => {
      const ratio = window.devicePixelRatio || 1;
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
      }
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, width, height);

      // Newest level on the right; the part not recorded yet is a row of dots
      const levels = levelsRef.current || [];
      const slots = Math.floor(width / BAR_STEP);
      for (let slot = 0; slot < slots; slot += 1) {
        const level = levels[levels.length - slots + slot];
        const recorded = level !== undefined;
        const barH = recorded ? barHeight(level, height - 4) : BAR_WIDTH;
        const x = width - (slots - slot) * BAR_STEP;
        const y = (height - barH) / 2;

        context.fillStyle = recorded ? "#334155" : "#cbd5e1";
        if (context.roundRect) {
          context.beginPath();
          context.roundRect(x, y, BAR_WIDTH, barH, BAR_WIDTH / 2);
          context.fill();
        } else {
          context.fillRect(x, y, BAR_WIDTH, barH);
        }
      }

      if (live) frame = requestAnimationFrame(draw);
    };

    draw();
    return () => cancelAnimationFrame(frame);
  }, [levelsRef, live]);

  return <canvas ref={canvasRef} className="h-10 w-full" aria-hidden="true" />;
}

const roundButton =
  "flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 focus-visible:ring-offset-1";

export default function VoiceRecorderBar({
  status,
  error,
  elapsedSeconds,
  levelsRef,
  onConfirm,
  onCancel,
  onRetry,
}) {
  const recording = status === DICTATION.RECORDING;
  const transcribing = status === DICTATION.TRANSCRIBING;
  const requesting = status === DICTATION.REQUESTING;
  const failed = status === DICTATION.FAILED;
  const nearLimit = DICTATION_MAX_SECONDS - elapsedSeconds <= WARNING_SECONDS;

  const announcement = recording
    ? "Recording. Press the tick when you are done."
    : transcribing
    ? "Transcribing your recording."
    : requesting
    ? "Waiting for the microphone."
    : failed
    ? error
    : "";

  return (
    <div
      role="group"
      aria-label="Voice input"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          onCancel();
        }
      }}
      className={`flex h-[82px] w-full items-center gap-2 rounded-lg border bg-white pl-3 pr-2 shadow-sm ${
        failed ? "border-red-200" : "border-orange-300 ring-2 ring-orange-400/20"
      }`}
    >
      <span className="sr-only" role="status" aria-live="polite">
        {announcement}
      </span>

      {failed ? (
        <>
          <p className="min-w-0 flex-1 text-xs leading-snug text-red-600">{error}</p>
          <button
            type="button"
            onClick={onRetry}
            autoFocus
            className="shrink-0 rounded-full bg-orange-500 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-orange-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 focus-visible:ring-offset-1"
          >
            Try again
          </button>
          <button
            type="button"
            onClick={onCancel}
            className={`${roundButton} text-slate-500 hover:bg-slate-100 hover:text-slate-700`}
            title="Discard recording"
            aria-label="Discard recording"
          >
            <HiXMark className="h-4 w-4" />
          </button>
        </>
      ) : (
        <>
          <div className="min-w-0 flex-1">
            {requesting ? (
              <p className="text-sm text-slate-500">Waiting for microphone...</p>
            ) : (
              <div className={transcribing ? "opacity-40" : ""}>
                <Waveform levelsRef={levelsRef} live={recording} />
              </div>
            )}
          </div>

          {recording && (
            <span
              className={`shrink-0 text-xs tabular-nums ${
                nearLimit ? "font-semibold text-red-500" : "text-slate-500"
              }`}
              title={`Stops by itself at ${formatTime(DICTATION_MAX_SECONDS)}`}
            >
              {formatTime(elapsedSeconds)}
            </span>
          )}
          {transcribing && (
            <span className="shrink-0 text-xs text-slate-500">Transcribing...</span>
          )}

          <button
            type="button"
            onClick={onCancel}
            className={`${roundButton} text-slate-500 hover:bg-slate-100 hover:text-slate-700`}
            title="Cancel (Esc)"
            aria-label="Cancel voice input"
          >
            <HiXMark className="h-4 w-4" />
          </button>

          {recording && (
            <button
              type="button"
              onClick={onConfirm}
              autoFocus
              className={`${roundButton} bg-orange-500 text-white hover:bg-orange-600`}
              title="Done (Enter)"
              aria-label="Done, transcribe the recording"
            >
              <HiCheck className="h-4 w-4" />
            </button>
          )}
          {transcribing && (
            <span className="flex h-8 w-8 shrink-0 items-center justify-center text-orange-500">
              <HiArrowPath className="h-4 w-4 animate-spin" aria-hidden="true" />
            </span>
          )}
        </>
      )}
    </div>
  );
}
