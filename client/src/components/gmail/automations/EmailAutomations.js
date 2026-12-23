// mail/automations/EmailAutomations.js
// Admin panel: every thread automation (auto-reply / follow-ups) in one place, with
// edit, pause, resume and stop. The editor is the same FollowUpPanel the thread header uses.
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import toast from "react-hot-toast";
import { Link } from "react-router-dom";
import { useSelector } from "react-redux";
import {
  FiAlertTriangle,
  FiChevronLeft,
  FiChevronRight,
  FiEdit2,
  FiExternalLink,
  FiLock,
  FiPause,
  FiPlay,
  FiRefreshCw,
  FiRepeat,
  FiSearch,
  FiSlash,
} from "react-icons/fi";
import { isAdmin } from "../../../utlis/checkPermission";
import { confirmAlert } from "../shared/ui/Swal";
import { FOLLOWUP_API, isLiveSchedule, useFollowUp } from "../thread/useFollowUp";
import FollowUpPanel from "../thread/FollowUpPanel";

const PAGE_SIZE = 25;

const TABS = [
  { key: "live", label: "Running" },
  { key: "active", label: "Active" },
  { key: "approval", label: "Awaiting approval" },
  { key: "paused", label: "Paused" },
  { key: "failed", label: "Failed" },
  { key: "ended", label: "Ended" },
  { key: "all", label: "All" },
];

const STATES = {
  active: { label: "Active", cls: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  approval: { label: "Awaiting approval", cls: "bg-amber-50 text-amber-700 ring-amber-200" },
  paused: { label: "Paused", cls: "bg-gray-100 text-gray-600 ring-gray-200" },
  failed: { label: "Failed", cls: "bg-red-50 text-red-700 ring-red-200" },
  stopped: { label: "Stopped", cls: "bg-slate-100 text-slate-600 ring-slate-200" },
  completed: { label: "Completed", cls: "bg-blue-50 text-blue-700 ring-blue-200" },
};

const STATUS_DONE = { pause: "Automation paused", resume: "Automation resumed", cancel: "Automation stopped" };

const fmt = (d) => new Date(d).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
const stateOf = (a) => (a.status === "active" && a.pending > 0 ? "approval" : a.status);
const threadLink = (a) => `/mail/${a.threadId}?companyName=${encodeURIComponent(a.companyName)}`;

// When the next follow-up goes out, or why there is none scheduled
function nextFollowUp(a) {
  if (!a.autoFollowUp || !isLiveSchedule(a)) return { text: "—" };
  if (a.status === "paused") return { text: "On hold while paused" };
  if (a.nextRunAt) return { text: fmt(a.nextRunAt), scheduled: true };
  if (a.sentCount >= a.maxFollowUps) return { text: "All sent" };
  if (a.pending > 0) return { text: "After the draft is decided" };
  return { text: "After our next message" };
}

const selectCls =
  "rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-sm text-gray-700 outline-none transition focus:border-orange-400 focus:ring-2 focus:ring-orange-100";
const iconBtn =
  "inline-flex size-8 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-500 transition hover:border-gray-300 hover:bg-gray-50 hover:text-gray-800 disabled:cursor-not-allowed disabled:opacity-40";

// Same editor as in the thread header, opened for the selected row
function AutomationEditorModal({ item, onClose, onChanged }) {
  const fu = useFollowUp({ companyName: item.companyName, threadId: item.threadId, onChanged });

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-[1px]" onClick={onClose} />
      <div className="relative w-full max-w-md">
        <p className="mb-2 truncate px-1 text-sm font-medium text-white drop-shadow">
          {item.thread?.subject || "(no subject)"}
        </p>
        {fu.loading ? (
          <div className="rounded-2xl border border-gray-200 bg-white p-10 text-center text-sm text-gray-500 shadow-2xl">
            Loading automation...
          </div>
        ) : (
          <FollowUpPanel fu={fu} onClose={onClose} onSaved={onClose} className="max-h-[85vh] w-full" />
        )}
      </div>
    </div>,
    document.body,
  );
}

export default function EmailAutomations() {
  const user = useSelector((state) => state.auth.auth?.user);
  const admin = isAdmin(user);

  const [filters, setFilters] = useState({ status: "live", companyName: "", createdBy: "", search: "", page: 1 });
  const [searchText, setSearchText] = useState("");
  const [data, setData] = useState({ items: [], counts: {}, creators: [], companies: [], total: 0, pages: 1, page: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");
  const [editing, setEditing] = useState(null);

  const requestNo = useRef(0); // ignore responses that arrive after a newer request

  const load = useCallback(async () => {
    if (!admin) return;
    const mine = ++requestNo.current;
    setLoading(true);
    try {
      const { data: res } = await axios.get(`${FOLLOWUP_API}/all`, {
        params: { ...filters, limit: PAGE_SIZE },
      });
      if (mine !== requestNo.current) return;
      setData(res);
      setError("");
    } catch (e) {
      if (mine !== requestNo.current) return;
      setError(e.response?.data?.message || "Could not load the automations");
    } finally {
      if (mine === requestNo.current) setLoading(false);
    }
  }, [filters, admin]);

  useEffect(() => {
    load();
  }, [load]);

  // search as you type, without a request per keystroke
  useEffect(() => {
    const id = setTimeout(() => {
      const search = searchText.trim();
      setFilters((f) => (f.search === search ? f : { ...f, search, page: 1 }));
    }, 350);
    return () => clearTimeout(id);
  }, [searchText]);

  const setFilter = (patch) => setFilters((f) => ({ ...f, ...patch, page: 1 }));

  const changeStatus = async (item, action) => {
    if (action === "cancel") {
      const { isConfirmed } = await confirmAlert({
        type: "warning",
        title: "Stop this automation?",
        text: `No more automatic emails will be sent on "${item.thread?.subject || "this thread"}", and drafts waiting for approval are discarded.`,
        confirmText: "Stop automation",
        cancelText: "Keep it",
      });
      if (!isConfirmed) return;
    }

    setBusyId(item._id);
    try {
      await axios.post(`${FOLLOWUP_API}/status`, {
        companyName: item.companyName,
        threadId: item.threadId,
        action,
      });
      toast.success(STATUS_DONE[action]);
    } catch (e) {
      toast.error(e.response?.data?.message || "Failed");
    } finally {
      setBusyId("");
      load(); // either way, show what is really there now
    }
  };

  if (!admin) {
    return (
      <div className="mx-auto max-w-md p-10">
        <div className="rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-sm">
          <FiLock className="mx-auto mb-3 size-6 text-gray-400" />
          <p className="text-sm font-semibold text-gray-800">Admins only</p>
          <p className="mt-1 text-sm text-gray-500">
            This page lists every email automation. You can manage your own from the thread it belongs to.
          </p>
        </div>
      </div>
    );
  }

  const { items, counts, creators, companies, total, pages, page } = data;
  const from = total ? (page - 1) * PAGE_SIZE + 1 : 0;
  const to = Math.min(total, page * PAGE_SIZE);
  const filtered = !!(filters.search || filters.companyName || filters.createdBy);

  return (
    <div className="mx-auto max-w-[1400px] space-y-4 p-6">
      {/* Title */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-orange-500 text-white">
            <FiRepeat className="size-5" />
          </span>
          <div>
            <h1 className="text-lg font-semibold text-gray-800">Email automations</h1>
            <p className="text-sm text-gray-500">
              Every auto-reply and follow-up set up on a thread. One automation per thread.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/mail"
            className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-sm text-gray-600 transition hover:border-gray-300 hover:text-gray-800"
          >
            Back to inbox
          </Link>
          <button
            onClick={load}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-sm text-gray-600 transition hover:border-orange-300 hover:text-orange-600"
          >
            <FiRefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
        {/* Status tabs */}
        <div className="flex flex-wrap items-center gap-1 border-b border-gray-100 px-3 pt-3" role="tablist">
          {TABS.map((t) => {
            const selected = filters.status === t.key;
            return (
              <button
                key={t.key}
                role="tab"
                aria-selected={selected}
                onClick={() => setFilter({ status: t.key })}
                className={`-mb-px inline-flex items-center gap-2 rounded-t-lg border-b-2 px-3 py-2 text-sm font-medium transition ${
                  selected
                    ? "border-orange-500 text-orange-600"
                    : "border-transparent text-gray-500 hover:text-gray-800"
                }`}
              >
                {t.label}
                <span
                  className={`rounded-full px-1.5 text-[11px] font-semibold tabular-nums leading-[18px] ${
                    selected ? "bg-orange-100 text-orange-700" : "bg-gray-100 text-gray-500"
                  }`}
                >
                  {counts?.[t.key] ?? 0}
                </span>
              </button>
            );
          })}
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2 border-b border-gray-100 bg-gray-50/60 px-3 py-2.5">
          <div className="relative min-w-[220px] flex-1">
            <FiSearch className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-gray-400" />
            <input
              type="search"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Search subject, recipient or creator"
              aria-label="Search automations"
              className={`${selectCls} w-full pl-8`}
            />
          </div>
          <select
            value={filters.createdBy}
            onChange={(e) => setFilter({ createdBy: e.target.value })}
            aria-label="Created by"
            className={selectCls}
          >
            <option value="">All creators</option>
            {creators.map((c) => (
              <option key={c._id} value={c._id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            value={filters.companyName}
            onChange={(e) => setFilter({ companyName: e.target.value })}
            aria-label="Company"
            className={`${selectCls} capitalize`}
          >
            <option value="">All companies</option>
            {companies.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          {filtered && (
            <button
              onClick={() => {
                setSearchText("");
                setFilters((f) => ({ status: f.status, companyName: "", createdBy: "", search: "", page: 1 }));
              }}
              className="text-sm font-medium text-orange-600 hover:underline"
            >
              Clear filters
            </button>
          )}
        </div>

        {error && (
          <div className="flex items-center justify-between gap-3 border-b border-red-100 bg-red-50 px-4 py-2.5 text-sm text-red-700">
            <span className="inline-flex items-center gap-2">
              <FiAlertTriangle className="size-4 shrink-0" /> {error}
            </span>
            <button onClick={load} className="font-semibold hover:underline">
              Try again
            </button>
          </div>
        )}

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1080px] text-left text-sm">
            <thead className="border-b border-gray-100 bg-white text-[11px] font-semibold uppercase tracking-wider text-gray-400">
              <tr>
                <th className="px-4 py-2.5">Thread</th>
                <th className="px-3 py-2.5">Automation</th>
                <th className="px-3 py-2.5">Progress</th>
                <th className="px-3 py-2.5">Next follow-up</th>
                <th className="px-3 py-2.5">Approval</th>
                <th className="px-3 py-2.5">Created by</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className={`divide-y divide-gray-100 ${loading ? "opacity-60" : ""}`}>
              {!items.length && (
                <tr>
                  <td colSpan={8} className="px-4 py-14 text-center text-sm text-gray-500">
                    {loading
                      ? "Loading automations..."
                      : filtered
                        ? "No automations match these filters."
                        : "No automations here yet. They are set up from the Auto email button on a thread."}
                  </td>
                </tr>
              )}

              {items.map((a) => {
                const state = STATES[stateOf(a)] || STATES.stopped;
                const live = isLiveSchedule(a);
                const busy = busyId === a._id;
                const next = nextFollowUp(a);
                const problem = a.status === "failed" ? a.lastError : "";

                return (
                  <tr key={a._id} className="align-top transition hover:bg-orange-50/30">
                    <td className="max-w-[300px] px-4 py-3">
                      <Link
                        to={threadLink(a)}
                        className="block truncate font-medium text-gray-800 hover:text-orange-600"
                        title={a.thread?.subject || ""}
                      >
                        {a.thread?.subject || "(no subject)"}
                      </Link>
                      <p className="mt-0.5 truncate text-xs text-gray-500">
                        {a.thread?.ref ? `#${a.thread.ref} · ` : ""}
                        <span className="capitalize">{a.companyName}</span>
                        {!a.thread && " · thread no longer exists"}
                      </p>
                    </td>

                    <td className="px-3 py-3">
                      <p className="text-gray-800">
                        {[a.autoFollowUp && `Follow-up every ${a.frequencyDays}d`, a.autoReply && "Auto-reply"]
                          .filter(Boolean)
                          .join(" + ")}
                      </p>
                      {a.autoFollowUp && (
                        <p className="mt-0.5 text-xs text-gray-500">
                          at {a.sendTime} · {a.timezone}
                        </p>
                      )}
                    </td>

                    <td className="whitespace-nowrap px-3 py-3 text-gray-700">
                      {a.autoFollowUp && (
                        <p className="tabular-nums">
                          {a.sentCount}/{a.maxFollowUps} follow-ups
                        </p>
                      )}
                      {a.autoReply && (
                        <p className="tabular-nums text-xs text-gray-500">
                          {a.replyCount}/{a.maxAutoReplies} replies
                        </p>
                      )}
                    </td>

                    <td className="whitespace-nowrap px-3 py-3">
                      <p className={next.scheduled ? "text-gray-800" : "text-gray-500"}>
                        {next.text}
                      </p>
                    </td>

                    <td className="whitespace-nowrap px-3 py-3">
                      {a.requireApproval ? (
                        <>
                          <p className="text-gray-700">By {a.createdByName || "creator"}</p>
                          {a.pending > 0 && (
                            <p className="mt-0.5 text-xs font-medium text-amber-700">
                              {a.pending} draft{a.pending > 1 ? "s" : ""} waiting
                            </p>
                          )}
                        </>
                      ) : (
                        <p className="text-gray-500">Not required</p>
                      )}
                    </td>

                    <td className="whitespace-nowrap px-3 py-3">
                      <p className="text-gray-800">{a.createdByName || "Unknown"}</p>
                      {a.lastEditedByName && a.lastEditedAt && (
                        <p className="mt-0.5 text-xs text-gray-500" title={fmt(a.lastEditedAt)}>
                          Changed by {a.lastEditedByName}
                        </p>
                      )}
                    </td>

                    <td className="px-3 py-3">
                      <span
                        className={`inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${state.cls}`}
                      >
                        {state.label}
                      </span>
                      {problem && (
                        <p className="mt-1 max-w-[180px] truncate text-xs text-red-600" title={problem}>
                          {problem}
                        </p>
                      )}
                      {!live && a.stopReason && a.status !== "failed" && (
                        <p className="mt-1 text-xs text-gray-500 first-letter:uppercase">{a.stopReason.replace(/_/g, " ")}</p>
                      )}
                    </td>

                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => setEditing(a)}
                          disabled={busy || !a.thread}
                          title={live ? "Edit automation" : "View / start again"}
                          aria-label={live ? "Edit automation" : "View or start again"}
                          className={iconBtn}
                        >
                          <FiEdit2 className="size-3.5" />
                        </button>
                        {live && (
                          <>
                            <button
                              onClick={() => changeStatus(a, a.status === "active" ? "pause" : "resume")}
                              disabled={busy}
                              title={a.status === "active" ? "Pause" : "Resume"}
                              aria-label={a.status === "active" ? "Pause automation" : "Resume automation"}
                              className={iconBtn}
                            >
                              {a.status === "active" ? <FiPause className="size-3.5" /> : <FiPlay className="size-3.5" />}
                            </button>
                            <button
                              onClick={() => changeStatus(a, "cancel")}
                              disabled={busy}
                              title="Stop"
                              aria-label="Stop automation"
                              className={`${iconBtn} hover:!border-red-200 hover:!bg-red-50 hover:!text-red-600`}
                            >
                              <FiSlash className="size-3.5" />
                            </button>
                          </>
                        )}
                        <Link to={threadLink(a)} title="Open thread" aria-label="Open thread" className={iconBtn}>
                          <FiExternalLink className="size-3.5" />
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between gap-3 border-t border-gray-100 px-4 py-2.5 text-sm text-gray-500">
          <p className="tabular-nums">
            {total ? `Showing ${from}–${to} of ${total}` : "Nothing to show"}
          </p>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setFilters((f) => ({ ...f, page: page - 1 }))}
              disabled={page <= 1 || loading}
              aria-label="Previous page"
              className={iconBtn}
            >
              <FiChevronLeft className="size-4" />
            </button>
            <span className="px-1 tabular-nums">
              Page {page} of {pages}
            </span>
            <button
              onClick={() => setFilters((f) => ({ ...f, page: page + 1 }))}
              disabled={page >= pages || loading}
              aria-label="Next page"
              className={iconBtn}
            >
              <FiChevronRight className="size-4" />
            </button>
          </div>
        </div>
      </div>

      {editing && (
        <AutomationEditorModal item={editing} onClose={() => setEditing(null)} onChanged={load} />
      )}
    </div>
  );
}
