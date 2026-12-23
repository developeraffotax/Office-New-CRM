// mail/thread/FollowUpControl.js
// Thread header button + popover. The editor itself is FollowUpPanel, the state is useFollowUp.
import { useRef, useState } from "react";
import { FiLock, FiRepeat } from "react-icons/fi";
import { useClickOutside } from "../../../utlis/useClickOutside";
import { useFollowUp } from "./useFollowUp";
import FollowUpPanel from "./FollowUpPanel";

export default function FollowUpControl({ companyName, threadId }) {
  const [open, setOpen] = useState(false);
  const fu = useFollowUp({ companyName, threadId });
  const { schedule, pending, live, creatorName, canManage } = fu;

  const containerRef = useRef();
  useClickOutside(containerRef, () => {
    // the project picker and the stop confirmation open outside this element
    if (fu.showProjects || fu.confirming) return;
    setOpen(false);
  });

  const active = live && schedule.status === "active";
  const label = live
    ? [
        schedule.autoReply && "Auto-reply",
        schedule.autoFollowUp &&
          `Every ${schedule.frequencyDays}d · ${schedule.sentCount}/${schedule.maxFollowUps}`,
      ]
        .filter(Boolean)
        .join(" + ") + (schedule.status === "paused" ? " (paused)" : "")
    : "Auto email";

  return (
    <div className="relative" ref={containerRef}>
      {/* Trigger */}
      <button
        onClick={() => setOpen((o) => !o)}
        title={live && creatorName ? `Created by ${creatorName}` : undefined}
        className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium shadow-sm transition ${
          active
            ? "border-orange-300 bg-orange-50 text-orange-600 hover:bg-orange-100"
            : "border-gray-300 bg-white text-gray-600 hover:bg-gray-100"
        }`}
      >
        {active ? (
          <span className="relative flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-orange-400 opacity-60" />
            <span className="relative inline-flex size-2 rounded-full bg-orange-500" />
          </span>
        ) : (
          <FiRepeat />
        )}
        {label}
        {/* someone else's running automation: view only */}
        {live && !canManage && <FiLock className="size-3 opacity-70" />}
        {pending > 0 && (
          <span className="min-w-[18px] rounded-full bg-amber-500 px-1.5 text-center text-[10px] font-bold leading-[18px] text-white">
            {pending}
          </span>
        )}
      </button>

      {open && (
        <FollowUpPanel
          fu={fu}
          onClose={() => setOpen(false)}
          onSaved={() => setOpen(false)}
          className="absolute right-0 top-11 z-50 max-h-[80vh] w-96 max-w-[calc(100vw-2rem)]"
        />
      )}
    </div>
  );
}
