import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { format, formatDistanceToNow, isToday, isYesterday } from "date-fns";
import { HiOutlineFingerPrint } from "react-icons/hi2";
import {
  IoAddCircleOutline,
  IoClose,
  IoCopyOutline,
  IoCreateOutline,
  IoPricetagOutline,
  IoSyncOutline,
  IoTrashOutline,
} from "react-icons/io5";
import { TbLoader2 } from "react-icons/tb";
import { useEscapeKey } from "../../utlis/useEscapeKey";

const API = `${process.env.REACT_APP_API_URL}/api/v1/subscriptions`;
const PAGE_SIZE = 50;
const MAX_VALUE_LENGTH = 160;

const ACTIONS = {
  created: { Icon: IoAddCircleOutline, tone: "bg-blue-50 text-blue-500" },
  updated: { Icon: IoCreateOutline, tone: "bg-purple-50 text-purple-500" },
  status_changed: { Icon: IoSyncOutline, tone: "bg-emerald-50 text-emerald-500" },
  type_status_changed: {
    Icon: IoPricetagOutline,
    tone: "bg-amber-50 text-amber-600",
  },
  copied: { Icon: IoCopyOutline, tone: "bg-cyan-50 text-cyan-600" },
  deleted: { Icon: IoTrashOutline, tone: "bg-red-50 text-red-500" },
};
const OTHER_ACTION = {
  Icon: HiOutlineFingerPrint,
  tone: "bg-gray-50 text-gray-500",
};

const toDate = (value) => {
  const date = new Date(value);
  return isNaN(date.getTime()) ? null : date;
};

// "Today", "Yesterday", then the date
const dayLabel = (date) => {
  if (isToday(date)) return "Today";
  if (isYesterday(date)) return "Yesterday";

  return format(
    date,
    date.getFullYear() === new Date().getFullYear() ? "EEE, d MMM" : "d MMM yyyy"
  );
};

// Splits a newest-first list into one block per day
const groupByDay = (activities) => {
  const days = [];

  for (const activity of activities) {
    const date = toDate(activity.createdAt);
    const key = date ? format(date, "yyyy-MM-dd") : "unknown";
    const last = days[days.length - 1];

    if (last && last.key === key) last.items.push(activity);
    else days.push({ key, label: date ? dayLabel(date) : "", items: [activity] });
  }

  return days;
};

const showValue = (value, kind, dateFormat = "dd-MMM-yyyy") => {
  if (kind === "list") return Array.isArray(value) ? value.join(", ") : "";
  if (value === null || value === undefined || value === "") return "";

  if (kind === "date") {
    const date = toDate(value);
    return date ? format(date, dateFormat) : String(value);
  }

  const text = String(value);
  return text.length > MAX_VALUE_LENGTH
    ? `${text.slice(0, MAX_VALUE_LENGTH)}…`
    : text;
};

// "Fee: 100 -> 120"
const ChangeLine = ({ change }) => {
  if (change.kind === "hidden") {
    return (
      <li>
        <span className="text-gray-500">{change.label}</span>{" "}
        <span className="text-gray-400">changed</span>
      </li>
    );
  }

  let from = showValue(change.from, change.kind);
  let to = showValue(change.to, change.kind);

  // Two times on the same day: the time tells them apart.
  if (change.kind === "date" && from && from === to) {
    from = showValue(change.from, "date", "dd-MMM-yyyy HH:mm");
    to = showValue(change.to, "date", "dd-MMM-yyyy HH:mm");
  }

  return (
    <li className="break-words">
      <span className="text-gray-500">{change.label}:</span>{" "}
      <span
        className={
          from ? "text-gray-400 line-through" : "italic text-gray-400"
        }
      >
        {from || "empty"}
      </span>
      <span className="mx-1 text-gray-400" aria-label="changed to">
        →
      </span>
      <span
        className={to ? "font-semibold text-gray-900" : "italic text-gray-400"}
      >
        {to || "empty"}
      </span>
    </li>
  );
};

const Avatar = ({ user }) => {
  const name = user?.name || "Unknown user";

  return user?.avatar ? (
    <img
      src={user.avatar}
      alt={name}
      className="size-9 rounded-full border border-gray-100 object-cover shadow-sm"
    />
  ) : (
    <div className="flex size-9 items-center justify-center rounded-full border border-white bg-slate-200 text-xs font-bold text-slate-600 shadow-sm">
      {name.charAt(0).toUpperCase()}
    </div>
  );
};

const ActivityItem = ({ activity, showSubscription, onOpenSubscription }) => {
  const { Icon, tone } = ACTIONS[activity.action] || OTHER_ACTION;
  const date = toDate(activity.createdAt);
  const message = activity.message || "made a change";
  // The message already says what a status change did.
  const changes = activity.action === "updated" ? activity.changes || [] : [];
  const clientName = activity.subscription?.clientName;
  const companyName = activity.subscription?.companyName;
  const subscriptionName =
    [clientName, companyName].filter(Boolean).join(" · ") || "Subscription";

  return (
    <li className="flex gap-3">
      <div className="relative shrink-0 self-start">
        <Avatar user={activity.performedBy} />
        <span
          className={`absolute -bottom-1 -right-1 flex size-4 items-center justify-center rounded-full border-2 border-white shadow-sm ${tone}`}
        >
          <Icon className="size-2.5" />
        </span>
      </div>

      <div className="min-w-0 flex-1 pt-0.5">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className="text-xs font-bold text-gray-900">
            {activity.performedBy?.name || "Unknown user"}
          </span>
          {date && (
            <span
              className="text-[10px] font-medium text-gray-400"
              title={format(date, "dd-MMM-yyyy hh:mm a")}
            >
              {formatDistanceToNow(date, { addSuffix: true })}
            </span>
          )}
        </div>

        {showSubscription &&
          (typeof onOpenSubscription === "function" ? (
            <button
              type="button"
              onClick={() => onOpenSubscription(activity.subscriptionId)}
              title="Open this subscription"
              className="max-w-full truncate text-left text-xs font-medium text-[#0078c8] hover:text-[#0053c8] hover:underline"
            >
              {subscriptionName}
            </button>
          ) : (
            <p className="truncate text-xs font-medium text-gray-600">
              {subscriptionName}
            </p>
          ))}

        <p className="break-words text-[13px] leading-snug text-gray-700">
          {message.charAt(0).toUpperCase() + message.slice(1)}
        </p>

        {changes.length > 0 && (
          <ul className="mt-1 space-y-0.5 text-xs">
            {changes.map((change) => (
              <ChangeLine key={change.field} change={change} />
            ))}
          </ul>
        )}

        {date && (
          <p className="mt-1 text-[10px] italic text-gray-400">
            {format(date, "hh:mm a")}
          </p>
        )}
      </div>
    </li>
  );
};

// What users did to one subscription, newest first. Without a subscriptionId:
// what they did to every subscription (the server allows that to admins only).
export default function SubscriptionActivity({
  subscriptionId,
  // Changes when something was done, to load the list again.
  refreshKey = 0,
  // Name the subscription on every entry.
  showSubscription = false,
  onOpenSubscription,
}) {
  const [activities, setActivities] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  // The last page came back empty: there is nothing older to ask for.
  const [exhausted, setExhausted] = useState(false);
  const [problem, setProblem] = useState("");

  // Only the answer to the newest load is used.
  const requestRef = useRef(0);

  const url = subscriptionId ? `${API}/${subscriptionId}/activity` : `${API}/activity`;

  const load = useCallback(async () => {
    const request = ++requestRef.current;

    try {
      const { data } = await axios.get(url, {
        params: { limit: PAGE_SIZE, skip: 0 },
      });
      if (request !== requestRef.current) return;

      setActivities(data?.activities || []);
      setTotal(data?.total || 0);
      setExhausted(false);
      setProblem("");
    } catch (error) {
      if (request !== requestRef.current) return;
      console.log(error);
      setProblem(
        error?.response?.data?.message || "Could not load the activity."
      );
    } finally {
      if (request === requestRef.current) setLoading(false);
    }
  }, [url]);

  useEffect(() => {
    load();

    return () => {
      // Drops the answer of a request that is still on its way.
      requestRef.current += 1;
    };
  }, [load, refreshKey]);

  const loadMore = async () => {
    if (loadingMore) return;

    const request = requestRef.current;
    setLoadingMore(true);

    try {
      const { data } = await axios.get(url, {
        params: { limit: PAGE_SIZE, skip: activities.length },
      });
      // The list was loaded again meanwhile: this page no longer fits it.
      if (request !== requestRef.current) return;

      const older = data?.activities || [];
      setActivities((current) => {
        const seen = new Set(current.map((activity) => activity._id));
        return [...current, ...older.filter((activity) => !seen.has(activity._id))];
      });
      setTotal(data?.total || 0);
      setExhausted(older.length === 0);
      setProblem("");
    } catch (error) {
      if (request !== requestRef.current) return;
      console.log(error);
      setProblem(
        error?.response?.data?.message || "Could not load older activity."
      );
    } finally {
      setLoadingMore(false);
    }
  };

  const days = useMemo(() => groupByDay(activities), [activities]);
  const hasMore = !exhausted && activities.length < total;

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 py-16 text-gray-400">
        <TbLoader2 className="size-6 animate-spin text-orange-500" />
        <span className="text-xs font-medium">Loading activity...</span>
      </div>
    );
  }

  return (
    <div>
      {problem && (
        <p className="mb-3 rounded-md border border-orange-200 bg-orange-50 px-3 py-2 text-sm text-gray-700">
          {problem}
        </p>
      )}

      {activities.length === 0 && !problem && (
        <div className="flex flex-col items-center justify-center py-14 text-center text-gray-400">
          <HiOutlineFingerPrint className="mb-2 size-10 opacity-60" />
          <p className="text-sm">No activity recorded yet</p>
          <p className="mt-1 text-xs">
            Changes made from now on will show up here.
          </p>
        </div>
      )}

      <div className="space-y-6">
        {days.map((day) => (
          <section key={day.key} aria-label={day.label}>
            <div className="mb-3 flex items-center gap-2">
              <h4 className="text-[10px] font-semibold uppercase tracking-wider text-gray-500">
                {day.label}
              </h4>
              <span className="h-px flex-1 bg-gray-100" />
            </div>

            <div className="relative">
              <div className="absolute bottom-2 left-[17px] top-2 w-[1.5px] bg-gray-100" />
              <ul className="relative space-y-5">
                {day.items.map((activity) => (
                  <ActivityItem
                    key={activity._id}
                    activity={activity}
                    showSubscription={showSubscription}
                    onOpenSubscription={onOpenSubscription}
                  />
                ))}
              </ul>
            </div>
          </section>
        ))}
      </div>

      {hasMore && (
        <div className="mt-5 flex justify-center">
          <button
            type="button"
            onClick={loadMore}
            disabled={loadingMore}
            className="flex items-center gap-2 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loadingMore && <TbLoader2 className="size-4 animate-spin" />}
            Load older activity
          </button>
        </div>
      )}
    </div>
  );
}

// Every subscription's activity, in a panel on the right. For admins.
export function SubscriptionActivityDrawer({
  refreshKey = 0,
  // Off while another popup is open on top of this one.
  escapeEnabled = true,
  onClose,
  onOpenSubscription,
}) {
  useEscapeKey(onClose, escapeEnabled);

  return (
    <div
      className="fixed inset-0 z-[499] flex justify-end bg-black/30 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Subscription activity"
        className="flex h-full w-full max-w-md flex-col bg-white shadow-xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-gray-200 px-4 py-3">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-gray-900">
              Subscription Activity
            </h2>
            <p className="text-xs text-gray-500">
              What users did to subscriptions, newest first
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            title="Close"
            aria-label="Close"
            className="rounded-md border bg-gray-50 p-1 hover:bg-gray-100 hover:shadow-md"
          >
            <IoClose className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4">
          <SubscriptionActivity
            refreshKey={refreshKey}
            showSubscription
            onOpenSubscription={onOpenSubscription}
          />
        </div>
      </aside>
    </div>
  );
}
