// mail/thread/FollowUpPanel.js
// The automation editor card. Rendered inside the thread header popover and inside the
// admin panel's modal; all state comes from useFollowUp().
import { useMemo } from "react";
import { useSelector } from "react-redux";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import {
  FiClock,
  FiLock,
  FiMessageCircle,
  FiPause,
  FiPlay,
  FiRepeat,
  FiShield,
  FiSlash,
  FiX,
} from "react-icons/fi";
import { HiXMark } from "react-icons/hi2";
import { IoBookmarkOutline } from "react-icons/io5";
import AiProjectManager from "../../ai/AiProjects/AiProjectManager"; // adjust path
import { useGetSignaturesQuery } from "../../../redux/api/signaturesApi";
import { isAdmin } from "../../../utlis/checkPermission";

const FREQS = [1, 2, 3, 5, 7, 10, 14, 30];

const BROWSER_TZ = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
const TZS = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [];
if (!TZS.includes(BROWSER_TZ)) TZS.unshift(BROWSER_TZ);

const fmt = (d) => new Date(d).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });

const labelCls = "mb-1 block text-xs font-medium text-gray-600";
const inputCls =
  "w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-sm text-gray-800 outline-none transition focus:border-orange-400 focus:ring-2 focus:ring-orange-100 disabled:cursor-not-allowed disabled:bg-gray-50 disabled:text-gray-500";

const STATUS_CHIP = {
  active: { text: "Active", cls: "bg-emerald-50 text-emerald-600" },
  paused: { text: "Paused", cls: "bg-gray-100 text-gray-500" },
};

// Selectable option card (still a real checkbox underneath)
function Check({ checked, onChange, label, hint, icon: Icon, disabled }) {
  return (
    <label
      className={`flex items-start gap-3 rounded-xl border p-3 transition ${
        disabled ? "cursor-not-allowed" : "cursor-pointer"
      } ${
        checked
          ? "border-orange-300 bg-orange-50/60 ring-1 ring-orange-200"
          : `border-gray-200 bg-white ${disabled ? "" : "hover:border-gray-300 hover:bg-gray-50"}`
      }`}
    >
      <span
        className={`flex size-8 shrink-0 items-center justify-center rounded-lg transition ${
          checked ? "bg-orange-500 text-white" : "bg-gray-100 text-gray-500"
        }`}
      >
        {Icon && <Icon className="size-4" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-gray-800">{label}</span>
        {hint && <span className="mt-0.5 block text-xs leading-snug text-gray-500">{hint}</span>}
      </span>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-1 size-4 shrink-0 accent-orange-500"
      />
    </label>
  );
}

// Sandboxed iframe: the signature looks the way it will in the email, and can never run scripts
function SignaturePreview({ html }) {
  const doc = `<!doctype html><html><head><meta charset="utf-8"><style>
    body{margin:0;padding:10px 12px;font:13px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#111827}
    p{margin:0}img{max-width:100%;height:auto}a{color:#2563eb}table{border-collapse:collapse}
  </style></head><body>${html}</body></html>`;

  return (
    <iframe
      title="Signature preview"
      sandbox=""
      srcDoc={doc}
      className="mt-2 h-28 w-full rounded-lg border border-gray-200 bg-white"
    />
  );
}

// fu: the object returned by useFollowUp(). onSaved: called after Start / Update / Stop succeed.
export default function FollowUpPanel({ fu, onClose, onSaved, className = "" }) {
  const {
    schedule,
    pending,
    form,
    set,
    live,
    saving,
    busyAction,
    canManage,
    isCreator,
    willBeMine,
    creatorName,
    creatorPossessive,
    projectMissing,
    savedSignature,
    signatureMissing,
    showProjects,
    setShowProjects,
  } = fu;

  // Signatures module. One cached request shared with the compose window; a signature belongs
  // to one company, so only this mailbox's are offered. The server sends only the signatures
  // assigned to the logged-in user (an admin gets all of them).
  const company = (fu.companyName || "").toLowerCase();
  const me = useSelector((state) => state.auth.auth?.user);
  const { data: allSignatures = [], isLoading: signaturesLoading } = useGetSignaturesQuery(
    fu.companyName,
    { skip: !fu.companyName, refetchOnMountOrArgChange: true },
  );
  const signatures = useMemo(
    () => allSignatures.filter((s) => s.company === company),
    [allSignatures, company],
  );
  const selectedSignature = signatures.find((s) => s._id === form.signatureId) || null;

  const readOnly = !canManage;
  const chip = live ? STATUS_CHIP[schedule.status] : null;

  // display only: decides whether the status panel has anything to show
  const hasStatus =
    (live && (schedule.autoFollowUp || schedule.autoReply)) ||
    pending > 0 ||
    (schedule && !live && schedule.stopReason) ||
    (live && schedule.lastEditedByName);

  const submit = async () => {
    if (await fu.save()) onSaved?.();
  };
  const stop = async () => {
    if (await fu.act("cancel")) onSaved?.();
  };

  return (
    <div
      className={`flex flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl ${className}`}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-3 border-b border-gray-100 bg-gray-50/70 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-orange-500 text-white">
            <FiRepeat className="size-4" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-gray-800">Email automation</p>
            <p className="truncate text-xs text-gray-500">
              {live && creatorName ? (
                <>
                  Created by <span className="font-medium text-gray-700">{creatorName}</span>
                </>
              ) : (
                "Auto-reply and follow-ups for this thread"
              )}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {chip && (
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${chip.cls}`}>
              {chip.text}
            </span>
          )}
          <button
            type="button"
            onClick={onClose}
            title="Close"
            className="rounded-md p-1 text-gray-400 transition hover:bg-gray-200 hover:text-gray-600"
          >
            <FiX className="size-4" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
        {readOnly && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800">
            <FiLock className="mt-0.5 size-3.5 shrink-0" />
            <p>
              This thread already has an automation. Only{" "}
              <span className="font-semibold">{creatorName || "its creator"}</span> or an admin can
              change or stop it.
            </p>
          </div>
        )}

        {/* one disabled fieldset turns every control below read-only */}
        <fieldset disabled={readOnly} className="min-w-0 space-y-4">
          <div className="space-y-2">
            <Check
              icon={FiMessageCircle}
              checked={form.autoReply}
              disabled={readOnly}
              onChange={(v) => set({ autoReply: v })}
              label="Auto-reply to client emails"
              hint="Answers right after a new email arrives. Only applies to emails received after you save."
            />
            <Check
              icon={FiClock}
              checked={form.autoFollowUp}
              disabled={readOnly}
              onChange={(v) => set({ autoFollowUp: v })}
              label="Auto follow-up if no response"
            />
          </div>

          {form.autoFollowUp && (
            <div className="space-y-3 rounded-xl border border-gray-200 bg-gray-50/60 p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                Follow-up schedule
              </p>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Send every</label>
                  <select
                    value={form.frequencyDays}
                    onChange={(e) => set({ frequencyDays: Number(e.target.value) })}
                    className={inputCls}
                  >
                    {/* keeps a saved value that is not one of the presets */}
                    {[...new Set([...FREQS, Number(form.frequencyDays)])]
                      .sort((a, b) => a - b)
                      .map((d) => (
                        <option key={d} value={d}>
                          {d} day{d > 1 ? "s" : ""}
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className={labelCls}>Max follow-ups</label>
                  <input
                    type="number"
                    min={Math.max(1, live ? schedule.sentCount || 0 : 1)}
                    max={10}
                    value={form.maxFollowUps}
                    onChange={(e) => set({ maxFollowUps: Number(e.target.value) })}
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className={labelCls}>Start date (optional)</label>
                  <input
                    type="date"
                    // a running automation may already be past its start date
                    min={live ? undefined : new Date().toISOString().slice(0, 10)}
                    value={form.startDate}
                    onChange={(e) => set({ startDate: e.target.value })}
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className={labelCls}>Send at</label>
                  <input
                    type="time"
                    value={form.sendTime}
                    onChange={(e) => set({ sendTime: e.target.value })}
                    className={inputCls}
                  />
                </div>
              </div>

              <div>
                <label className={labelCls}>Timezone</label>
                <select
                  value={form.timezone}
                  onChange={(e) => set({ timezone: e.target.value })}
                  className={inputCls}
                >
                  {(TZS.includes(form.timezone) ? TZS : [form.timezone, ...TZS]).map((z) => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <Check
            icon={FiShield}
            checked={form.requireApproval}
            disabled={readOnly}
            onChange={(v) => set({ requireApproval: v })}
            label={
              willBeMine
                ? "Ask for my approval before sending"
                : `Ask for ${creatorPossessive} approval before sending`
            }
            hint={
              willBeMine
                ? "The AI writes the draft; you approve or edit it before it goes out."
                : `The AI writes the draft; ${creatorName || "the creator"} approves or edits it before it goes out.`
            }
          />

          {/* AI project */}
          <div>
            <label className={labelCls}>AI project</label>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowProjects(true)}
                className={`flex min-w-0 flex-1 items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-sm transition disabled:cursor-not-allowed ${
                  form.project
                    ? "border-orange-200 bg-orange-50 text-orange-700 enabled:hover:bg-orange-100/70"
                    : "border-dashed border-gray-300 text-gray-500 enabled:hover:border-gray-400 enabled:hover:bg-gray-50"
                }`}
              >
                <IoBookmarkOutline className="shrink-0" />
                <span className="truncate">{form.project?.name || "No project (default tone)"}</span>
              </button>
              {form.project && !readOnly && (
                <button
                  type="button"
                  onClick={() => set({ project: null })}
                  title="Unlink project"
                  className="rounded-md p-1.5 text-gray-400 transition hover:bg-red-50 hover:text-red-600"
                >
                  <HiXMark className="size-4" />
                </button>
              )}
            </div>
            {projectMissing && !form.project && (
              <p className="mt-1.5 text-xs text-amber-600">
                The linked project was deleted, so default settings are used. Pick another and save.
              </p>
            )}
          </div>

          {/* Signature (signatures module) */}
          <div>
            <label htmlFor="automation-signature" className={labelCls}>
              Signature
            </label>
            <select
              id="automation-signature"
              value={form.signatureId}
              onChange={(e) => set({ signatureId: e.target.value })}
              className={inputCls}
            >
              <option value="">No signature (the AI writes the sign-off)</option>
              {/* keeps the saved choice visible until the list has loaded */}
              {form.signatureId && !selectedSignature && (
                <option value={form.signatureId}>
                  {savedSignature?._id === form.signatureId ? savedSignature.name : "Selected signature"}
                </option>
              )}
              {signatures.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.name}
                  {s.is_default ? " (default)" : ""}
                </option>
              ))}
            </select>

            {selectedSignature && (
              <>
                <SignaturePreview html={selectedSignature.html} />
                <p className="mt-1.5 text-xs leading-snug text-gray-500">
                  Added under every email this automation sends. The AI leaves its own sign-off out.
                </p>
              </>
            )}
            {signatureMissing && !form.signatureId && (
              <p className="mt-1.5 text-xs text-amber-600">
                The signature that was selected no longer exists, so emails go out without it. Pick
                another and save.
              </p>
            )}
            {!signaturesLoading && !signatures.length && !readOnly && isAdmin(me) && (
              <p className="mt-1.5 text-xs text-gray-500">
                No signatures for this company yet.{" "}
                <Link
                  to="/settings/signatures"
                  className="font-medium text-orange-600 underline-offset-2 hover:underline"
                >
                  Add one
                </Link>
              </p>
            )}
            {!signaturesLoading && !signatures.length && !readOnly && !isAdmin(me) && (
              <p className="mt-1.5 text-xs text-gray-500">
                No signature of this company is assigned to you. Ask an admin to assign one.
              </p>
            )}
          </div>

          {/* Instructions */}
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-xs font-medium text-gray-600">Instructions (optional)</label>
              <span className="text-[11px] tabular-nums text-gray-400">
                {form.customInstructions.length}/800
              </span>
            </div>
            <textarea
              rows={3}
              maxLength={800}
              value={form.customInstructions}
              onChange={(e) => set({ customInstructions: e.target.value })}
              className={`${inputCls} resize-none`}
              placeholder="e.g. mention the quote we sent"
            />
          </div>
        </fieldset>

        {/* Status */}
        {hasStatus && (
          <div className="space-y-1.5 rounded-xl border border-gray-200 bg-gray-50/70 px-3.5 py-3">
            {live && schedule.autoFollowUp && (
              <p className="text-xs text-gray-600">
                {schedule.status === "paused"
                  ? "Follow-ups are on hold while the automation is paused"
                  : schedule.nextRunAt
                    ? `Next follow-up: ${fmt(schedule.nextRunAt)}`
                    : schedule.sentCount >= schedule.maxFollowUps
                      ? `All ${schedule.maxFollowUps} follow-ups were sent`
                      : pending > 0
                        ? "Next follow-up is waiting for approval"
                        : "Follow-up timer starts after our next message"}
              </p>
            )}
            {live && schedule.autoFollowUp && (
              <p className="text-xs text-gray-600">
                Follow-ups sent: {schedule.sentCount}/{schedule.maxFollowUps}
              </p>
            )}
            {live && schedule.autoReply && (
              <p className="text-xs text-gray-600">
                Auto-replies sent: {schedule.replyCount}/{schedule.maxAutoReplies}
              </p>
            )}

            {pending > 0 && (
              <div className="flex w-full items-center justify-between gap-2 rounded-lg bg-blue-50 px-2.5 py-1.5 text-xs text-blue-600">
                <p>
                  {pending} draft{pending > 1 ? "s" : ""} awaiting{" "}
                  {isCreator ? "your" : creatorPossessive} approval
                </p>
                {/* only the creator can open and decide on them */}
                {isCreator && (
                  <Link to={`/pending-approvals`} className="font-semibold underline-offset-2 hover:underline">
                    View
                  </Link>
                )}
              </div>
            )}

            {schedule && !live && schedule.stopReason && (
              <p className="text-xs text-gray-500">
                Stopped: {schedule.stopReason.replace(/_/g, " ")}
              </p>
            )}

            {live && schedule.lastEditedByName && schedule.lastEditedAt && (
              <p className="text-[11px] text-gray-400">
                Last changed by {schedule.lastEditedByName} · {fmt(schedule.lastEditedAt)}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Footer */}
      {readOnly ? (
        <div className="flex items-center gap-2 border-t border-gray-100 bg-gray-50/70 px-4 py-3 text-xs text-gray-500">
          <FiLock className="size-3.5 shrink-0" />
          View only
        </div>
      ) : (
        <div className="flex items-center gap-2 border-t border-gray-100 bg-white px-4 py-3">
          <button
            onClick={submit}
            disabled={saving || !!busyAction || (!form.autoReply && !form.autoFollowUp)}
            className="flex-1 rounded-lg bg-orange-500 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? "Saving..." : live ? "Update" : "Start"}
          </button>
          {live && (
            <>
              <button
                onClick={() => fu.act(schedule.status === "active" ? "pause" : "resume")}
                disabled={saving || !!busyAction}
                className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {schedule.status === "active" ? (
                  <FiPause className="size-3.5" />
                ) : (
                  <FiPlay className="size-3.5" />
                )}
                {schedule.status === "active" ? "Pause" : "Resume"}
              </button>
              <button
                onClick={stop}
                disabled={saving || !!busyAction}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-sm text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <FiSlash className="size-3.5" />
                Stop
              </button>
            </>
          )}
        </div>
      )}

      {/* Same project picker as the reply selector. Portal avoids being clipped by the popover. */}
      {showProjects &&
        createPortal(
          <AiProjectManager
            companyName={(fu.companyName || "").toLowerCase()}
            project={form.project || { _id: "", name: "", companyName: "" }}
            onClose={() => setShowProjects(false)}
            onSelect={(p) => {
              set({ project: { _id: p._id, name: p.name, companyName: p.companyName } });
              setShowProjects(false);
            }}
          />,
          document.body,
        )}
    </div>
  );
}
