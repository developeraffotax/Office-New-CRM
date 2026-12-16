import { useEffect, useState, useCallback, useRef } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import {
  HiArrowPath,
  HiOutlineDocumentDuplicate,
  HiCheckCircle,
  HiXMark,
  HiOutlineMicrophone,
} from "react-icons/hi2";
import { RiRobot2Line } from "react-icons/ri";
import { BsFillReplyAllFill } from "react-icons/bs";
import { CiEdit } from "react-icons/ci";
import AiProjectManager from "./AiProjects/AiProjectManager";
import { IoBookmarkOutline } from "react-icons/io5";
import { HiOutlineDocumentText, HiOutlineDocument } from "react-icons/hi2";

const API_URL = `${process.env.REACT_APP_API_URL}/api/v1/ai/generate-email-replies`;
const STORAGE_KEY = "ai_selected_project";

// Skeleton Component
const SkeletonCard = () => (
  <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-sm animate-pulse">
    <div className="h-4 w-16 bg-slate-200 rounded-md mb-3"></div>
    <div className="space-y-2">
      <div className="h-3 bg-slate-200 rounded w-full"></div>
      <div className="h-3 bg-slate-200 rounded w-[90%]"></div>
      <div className="h-3 bg-slate-200 rounded w-[75%]"></div>
      <div className="h-3 bg-slate-200 rounded w-[85%]"></div>
      <div className="h-3 bg-slate-200 rounded w-[60%]"></div>
    </div>
  </div>
);

export default function AIReplySelector({ threadId, onSelect, companyName }) {
  const [loading, setLoading] = useState(false);
  const [replies, setReplies] = useState([]);
  const [selectedIndex, setSelectedIndex] = useState(null);
  const [showProjectsModal, setShowProjectsModal] = useState(false);
  const [customInstructions, setCustomInstructions] = useState("");
  const [showPrompt, setShowPrompt] = useState(true);
  const [replyType, setReplyType] = useState("brief"); // "brief" | "comprehensive"
  const [voiceMode, setVoiceMode] = useState(false); // spoken instruction replaces brief/comprehensive
  const [isListening, setIsListening] = useState(false);

  const [project, setProject] = useState(() => {
    try {
      const saved = localStorage.getItem(
        `${STORAGE_KEY}-${companyName.toLowerCase()}`
      );
      return saved
        ? JSON.parse(saved)
        : { _id: "", name: "", companyName: "" };
    } catch {
      return { _id: "", name: "", companyName: "" };
    }
  });

  const abortControllerRef = useRef(null);
  const recognitionRef = useRef(null);
  const voiceBasePromptRef = useRef("");
  const voiceTranscriptRef = useRef("");
  const voiceErrorRef = useRef(false);
  const cancelVoiceSessionRef = useRef(false);
  const generateRepliesRef = useRef(null);
  const promptInputRef = useRef(null);

  const generateReplies = useCallback(async ({
    instructions = customInstructions,
    type = replyType,
    voice = voiceMode,
  } = {}) => {
    const trimmedInstructions = instructions.trim();
    // Voice mode needs an instruction to follow; without one use brief/comprehensive
    const isVoice = voice && !!trimmedInstructions;
    setVoiceMode(isVoice);

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;

    setLoading(true);
    setSelectedIndex(null);
    setReplies([]);

    // Only one option based on the selected type
    const options = type === "brief" ? [2] : [4];
    const label = isVoice
      ? "Voice"
      : type === "brief"
        ? "Brief"
        : "Comprehensive";

    let completedCount = 0;

    options.forEach(async (option) => {
      try {
        const { data } = await axios.post(
          API_URL,
          {
            threadId,
            customInstructions: trimmedInstructions || undefined,
            projectId: project?._id,
            companyName: companyName?.toLowerCase(),
            ...(isVoice ? { voiceMode: true } : { optionNumber: option }),
          },
          { signal: controller.signal }
        );

        if (!controller.signal.aborted) {
          setReplies((prev) => [...prev, { ...data.reply, label }]);
        }
      } catch (err) {
        if (!axios.isCancel(err)) {
          console.error(`Failed to generate Option ${option}`, err);
        }
      } finally {
        completedCount += 1;
        if (completedCount === options.length && !controller.signal.aborted) {
          setLoading(false);
        }
      }
    });
  }, [threadId, project?._id, companyName, customInstructions, replyType, voiceMode]);

  generateRepliesRef.current = generateReplies;

  // Regenerate when thread / project / company changes.
  // Reply type changes are handled in handleTypeChange.
  useEffect(() => {
    generateReplies();
    return () => abortControllerRef.current?.abort();
  }, [threadId, project?._id, companyName]);

  useEffect(() => {
    return () => {
      cancelVoiceSessionRef.current = true;
      recognitionRef.current?.abort();
    };
  }, []);

  const handleVoiceInput = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      return;
    }

    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      toast.error("Speech recognition is not supported in this browser.");
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = navigator.language || "en-US";
    recognition.continuous = false;
    recognition.interimResults = true;

    voiceBasePromptRef.current = customInstructions.trim();
    voiceTranscriptRef.current = "";
    voiceErrorRef.current = false;
    cancelVoiceSessionRef.current = false;

    recognition.onresult = (event) => {
      const transcript = Array.from(event.results)
        .map((result) => result[0].transcript.trim())
        .filter(Boolean)
        .join(" ");

      voiceTranscriptRef.current = transcript;
      setCustomInstructions(
        [voiceBasePromptRef.current, transcript].filter(Boolean).join(" ")
      );
    };

    recognition.onerror = (event) => {
      voiceErrorRef.current = true;
      const messages = {
        "audio-capture": "No microphone was found.",
        "not-allowed": "Please allow microphone access to use voice input.",
        "service-not-allowed": "Speech recognition is not available.",
        "no-speech": "No speech was detected. Please try again.",
        network: "Speech recognition failed because of a network error.",
      };
      toast.error(
        messages[event.error] || "Voice input failed. Please try again."
      );
    };

    recognition.onend = () => {
      recognitionRef.current = null;
      if (cancelVoiceSessionRef.current) return;

      setIsListening(false);
      const transcript = voiceTranscriptRef.current.trim();
      if (!transcript || voiceErrorRef.current) return;

      const instructions = [
        voiceBasePromptRef.current,
        transcript,
      ]
        .filter(Boolean)
        .join(" ");
      setCustomInstructions(instructions);
      generateRepliesRef.current?.({ instructions, voice: true });
    };

    recognitionRef.current = recognition;
    setIsListening(true);

    try {
      recognition.start();
    } catch (error) {
      recognitionRef.current = null;
      setIsListening(false);
      console.error("Failed to start speech recognition", error);
      toast.error("Could not start voice input. Please try again.");
    }
  };

  const copyToClipboard = (e, text) => {
    e.stopPropagation();
    const formattedText = text
      .replace(/<\/p>/gi, "\n\n")
      .replace(/<p[^>]*>/gi, "")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<[^>]+>/g, "")
      .replace(/\n{3,}/g, "\n\n")
      .trim();

    navigator.clipboard.writeText(formattedText);
    toast.success("Copied to clipboard", { id: "copy-toast" });
  };

  const handleUnlinkProject = (e) => {
    e.stopPropagation();
    const emptyProject = { _id: "", name: "", companyName: "" };
    setProject(emptyProject);
    localStorage.removeItem(
      `${STORAGE_KEY}-${companyName.toLowerCase()}`
    );
  };

  const handleTypeChange = (type) => {
    if (type === replyType && !voiceMode) return;
    setReplyType(type);
    generateReplies({ type, voice: false });
  };

  // Clears the custom instructions and leaves voice mode (does not regenerate)
  const handleClearInstructions = () => {
    setCustomInstructions("");
    setVoiceMode(false);
    promptInputRef.current?.focus();
  };

  // Neither type is active while a spoken instruction is in control
  const activeType = isListening || voiceMode ? null : replyType;

  return (
    <div className="h-full flex flex-col bg-white rounded-xl shadow-2xl ring-1 ring-slate-200/70 overflow-hidden animate-fade-in">
      <div className="bg-white h-full flex flex-col">
        {/* Header */}
        <div className="px-3 py-2.5 bg-white border-b border-slate-200/80 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-orange-500 to-red-500 shadow-sm shadow-orange-500/30">
              <BsFillReplyAllFill className="w-3.5 h-3.5 text-white" />
            </div>
            <div className="flex items-center gap-1.5 text-xs min-w-0">
              <span className="font-semibold text-slate-800">Suggestions</span>
              <span className="text-slate-300">/</span>
              <div className="flex items-center gap-0.5 min-w-0">
                <button
                  onClick={() => setShowProjectsModal(true)}
                  className={`flex items-center gap-1 px-2 py-1 rounded-full border transition-all max-w-[130px] ${
                    project._id
                      ? "border-orange-200 bg-orange-50 text-orange-700 hover:bg-orange-100"
                      : "border-slate-200 text-slate-500 hover:bg-slate-50 hover:border-slate-300"
                  }`}
                >
                  <span className="font-medium truncate">
                    {project?.name || "Project"}
                  </span>
                  {!project._id && (
                    <IoBookmarkOutline className="w-3 h-3 text-slate-400 shrink-0" />
                  )}
                </button>
                {project._id && (
                  <button
                    onClick={handleUnlinkProject}
                    className="p-1 hover:bg-red-50 text-slate-400 hover:text-red-600 rounded-full transition-colors"
                  >
                    <HiXMark className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Right side controls */}
          <div className="flex items-center gap-1 shrink-0">
            {/* Brief / Comprehensive Toggle */}
            <div className="flex items-center bg-slate-100 rounded-lg p-0.5">
              <button
                onClick={() => handleTypeChange("brief")}
                disabled={isListening}
                title="Brief"
                className={`p-1.5 rounded-md transition-all ${
                  activeType === "brief"
                    ? "bg-white text-orange-600 shadow-sm"
                    : "text-slate-400 hover:text-slate-600"
                }`}
              >
                <HiOutlineDocument className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => handleTypeChange("comprehensive")}
                disabled={isListening}
                title="Comprehensive"
                className={`p-1.5 rounded-md transition-all ${
                  activeType === "comprehensive"
                    ? "bg-white text-orange-600 shadow-sm"
                    : "text-slate-400 hover:text-slate-600"
                }`}
              >
                <HiOutlineDocumentText className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="w-[1px] h-4 bg-slate-200 mx-1" />

            <button
              onClick={() => setShowPrompt((v) => !v)}
              className={`p-1.5 rounded-lg transition-colors ${
                showPrompt
                  ? "text-orange-600 bg-orange-50"
                  : "text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              }`}
              title="Custom instructions"
            >
              <CiEdit className="w-4 h-4" />
            </button>

            <button
              onClick={() => generateReplies()}
              disabled={loading}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-700 transition-colors disabled:opacity-50"
              title="Regenerate"
            >
              <HiArrowPath
                className={`w-4 h-4 ${loading ? "animate-spin" : ""}`}
              />
            </button>
          </div>
        </div>

        {showPrompt && (
          <div className="px-4 py-3 border-b border-slate-200/80 bg-slate-50/60">
            <div className="relative">
              <textarea
                ref={promptInputRef}
                value={customInstructions}
                onChange={(e) => setCustomInstructions(e.target.value)}
                disabled={isListening}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    if (!customInstructions?.trim()) return;
                    generateReplies();
                  }
                }}
                placeholder="Press ENTER to regenerate..."
                className="w-full resize-none rounded-lg border border-slate-200 bg-white pl-3 pr-9 py-2.5 text-sm text-slate-700 placeholder:text-slate-400 shadow-sm transition-shadow focus:border-orange-400 focus:ring-2 focus:ring-orange-400/30 outline-none disabled:bg-slate-50 disabled:text-slate-500"
                rows={3}
              />
              {customInstructions && !isListening && (
                <button
                  type="button"
                  onClick={handleClearInstructions}
                  className="absolute top-2 right-2 p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
                  title="Clear instructions"
                  aria-label="Clear instructions"
                >
                  <HiXMark className="h-4 w-4" />
                </button>
              )}
            </div>
            <div className="mt-2 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleVoiceInput}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                  isListening
                    ? "border-red-200 bg-red-50 text-red-600"
                    : voiceMode
                    ? "border-orange-200 bg-orange-50 text-orange-700 hover:bg-orange-100"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:border-slate-300"
                }`}
                title={
                  isListening
                    ? "Stop voice input"
                    : "Say what the email should say. Replaces Brief / Comprehensive"
                }
              >
                {isListening ? (
                  <HiXMark className="h-4 w-4" />
                ) : (
                  <HiOutlineMicrophone className="h-4 w-4" />
                )}
                {isListening ? "Stop listening" : "Speak"}
              </button>
              {isListening ? (
                <span
                  className="flex items-center gap-1.5 text-xs text-red-500"
                  role="status"
                >
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-red-500" />
                  </span>
                  Listening...
                </span>
              ) : (
                <span className="text-[11px] text-slate-400">
                  Shift + Enter for new line
                </span>
              )}
            </div>
          </div>
        )}

        {/* Main Content Area */}
        <div className="flex-1 overflow-y-auto bg-slate-50/50 p-3">
          <div className="space-y-3">
            {/* Single Reply Card */}
            {replies.map((r, i) => {
              const isSelected = selectedIndex === i;

              // console.log("Reply content:", r.content); // Debugging line
              return (
                <div
                  key={i}
                  onClick={() => {
                    setSelectedIndex(i);
                    onSelect(r.content);
                  }}
                  className={`group relative p-4 rounded-xl cursor-pointer transition-all border animate-pop shadow-sm ${
                    isSelected
                      ? "bg-orange-50/50 border-orange-400 ring-2 ring-orange-500/10 shadow-orange-500/10"
                      : "bg-white border-slate-200 hover:border-orange-200 hover:shadow-md"
                  }`}
                >
                  <div className="flex items-center justify-between mb-2.5">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                          isSelected
                            ? "bg-orange-100 text-orange-700"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {r.label}
                      </span>
                      {isSelected && (
                        <span className="flex items-center gap-1 text-orange-600 text-[10px] font-semibold">
                          <HiCheckCircle className="w-3.5 h-3.5" /> Selected
                        </span>
                      )}
                    </div>
                    <button
                      onClick={(e) => copyToClipboard(e, r.content)}
                      className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1.5 text-slate-400 hover:text-orange-600 hover:bg-orange-50 rounded-md transition-all"
                      title="Copy to clipboard"
                    >
                      <HiOutlineDocumentDuplicate className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Full visible text – no line-clamp */}
                  <div
                    className="text-sm text-slate-700 leading-snug prose prose-sm max-w-none
                              prose-p:my-0.5 prose-p:leading-snug"
                    dangerouslySetInnerHTML={{ __html: r.content }}
                  />
                </div>
              );
            })}

            {/* Skeleton while loading */}
            {loading && replies.length === 0 && <SkeletonCard />}

            {/* Empty State */}
            {!loading && replies.length === 0 && (
              <div className="h-64 flex flex-col items-center justify-center text-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white border border-slate-200 shadow-sm mb-3">
                  <RiRobot2Line className="w-8 h-8 text-slate-300" />
                </div>
                <p className="text-sm text-slate-500">No suggestions yet</p>
                <button
                  onClick={() => generateReplies()}
                  className="mt-3 rounded-full bg-orange-50 px-4 py-1.5 text-sm font-semibold text-orange-600 hover:bg-orange-100 transition-colors"
                >
                  Generate
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {showProjectsModal && (
        <AiProjectManager
          companyName={companyName.toLowerCase()}
          onClose={() => setShowProjectsModal(false)}
          onSelect={(p) => {
            setProject(p);
            localStorage.setItem(
              `${STORAGE_KEY}-${companyName.toLowerCase()}`,
              JSON.stringify(p)
            );
            setShowProjectsModal(false);
          }}
          project={project}
        />
      )}
    </div>
  );
}