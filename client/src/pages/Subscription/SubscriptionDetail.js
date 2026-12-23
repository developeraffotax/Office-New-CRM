import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { format } from "date-fns";
import { AiOutlineEdit } from "react-icons/ai";
import { FaUndo } from "react-icons/fa";
import { FaRegCircleCheck } from "react-icons/fa6";
import { IoClose } from "react-icons/io5";
import { TbLoader2 } from "react-icons/tb";
import Loader from "../../utlis/Loader";
import { hasSubrole } from "../../utlis/checkPermission";
import { isAdmin } from "../../utlis/isAdmin";
import { useEscapeKey } from "../../utlis/useEscapeKey";
import { getStatus } from "./utils/utils";
import SubscriptionActivity from "./SubscriptionActivity";
import TypeBoard from "./TypeBoard";
import TypeChips, { getReadableTextColor, toIdSet } from "./TypeChips";

const formatDate = (value) => {
  if (!value) return "";
  const date = new Date(value);
  return isNaN(date.getTime()) ? "" : format(date, "dd-MMM-yyyy");
};

// Same sum as the table's "Time" column.
const getDuration = (start, end) => {
  if (!start || !end) return "";

  const months = Math.round(
    (new Date(end).getTime() - new Date(start).getTime()) /
      (1000 * 60 * 60 * 24 * 30.44)
  );

  if (isNaN(months)) return "";
  return months > 0 ? `${months} Month${months > 1 ? "s" : ""}` : "Expired";
};

const TABS = [
  { key: "details", label: "Details" },
  { key: "activity", label: "Activity" },
];

// A titled box. Holds label/value rows unless `list` is false.
const Section = ({ title, children, className = "", list = true }) => (
  <section
    className={`rounded-lg border border-gray-200 bg-white overflow-hidden ${className}`}
  >
    <h3 className="px-3 py-2 text-sm font-medium tracking-wide text-white bg-[#254e7f]">
      {title}
    </h3>
    {list ? <dl className="divide-y divide-gray-100">{children}</dl> : children}
  </section>
);

const Row = ({ label, children }) => {
  const isEmpty =
    children === undefined ||
    children === null ||
    children === "" ||
    children === false;

  return (
    <div className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-3 px-3 py-2 text-sm">
      <dt className="text-gray-500">{label}</dt>
      <dd className="text-gray-900 break-words">
        {isEmpty ? <span className="text-gray-300">-</span> : children}
      </dd>
    </div>
  );
};

const LoginRow = ({ label, user, password }) => (
  <Row label={label}>
    {user || password ? (
      <span className="grid grid-cols-2 gap-2">
        <span className="break-all">{user || "-"}</span>
        <span className="break-all border-l border-gray-200 pl-2">
          {password || "-"}
        </span>
      </span>
    ) : null}
  </Row>
);

export default function SubscriptionDetail({
  subscriptionId,
  initialData,
  // Changes when the subscription was edited somewhere else, to load it again.
  refreshKey = 0,
  auth,
  users = [],
  // Off while another popup is open on top of this one.
  escapeEnabled = true,
  onClose,
  onEdit,
  onMarkCompleted,
  onMarkInProgress,
  // Called after a type of this subscription changed its status.
  onChanged,
}) {
  const [subscription, setSubscription] = useState(initialData || null);
  const [loading, setLoading] = useState(!initialData);
  const [problem, setProblem] = useState("");
  const [acting, setActing] = useState(false);

  const [draggingType, setDraggingType] = useState(false);

  const [tab, setTab] = useState("details");
  // Goes up when something was done here, so the Activity tab loads again.
  const [activityKey, setActivityKey] = useState(0);

  // Only the answer to the newest request is used.
  const requestRef = useRef(0);
  // Type moves being saved right now.
  const pendingMovesRef = useRef(0);

  // While a type is being dragged, Escape cancels the drag, not the popup.
  useEscapeKey(onClose, escapeEnabled && !draggingType);

  const loadSubscription = useCallback(async () => {
    const request = ++requestRef.current;

    try {
      const { data } = await axios.get(
        `${process.env.REACT_APP_API_URL}/api/v1/subscriptions/fetch/single/${subscriptionId}`
      );
      if (request !== requestRef.current) return;

      if (data?.subscription) {
        setSubscription(data.subscription);
        setProblem("");
      } else {
        setSubscription(null);
        setProblem("This subscription no longer exists.");
      }
    } catch (error) {
      if (request !== requestRef.current) return;
      console.log(error);
      setProblem("Could not load the latest details.");
    } finally {
      if (request === requestRef.current) setLoading(false);
    }
  }, [subscriptionId]);

  useEffect(() => {
    loadSubscription();

    return () => {
      // Drops the answer of a request that is still on its way.
      requestRef.current += 1;
    };
  }, [loadSubscription, refreshKey]);

  const scope = useMemo(
    () => ({
      edit: hasSubrole(auth?.user, "Subscription", "Edit") || false,
      markCompleted:
        hasSubrole(auth?.user, "Subscription", "Mark Completed") || false,
      markInProgress:
        hasSubrole(auth?.user, "Subscription", "Mark In-Progress") || false,
    }),
    [auth]
  );

  const runAction = async (action) => {
    if (acting || typeof action !== "function") return;

    setActing(true);
    try {
      await action(subscriptionId);
      await loadSubscription();
    } finally {
      setActing(false);
      setActivityKey((key) => key + 1);
    }
  };

  const setTypeLocally = (typeId, status) =>
    setSubscription((current) => {
      if (!current) return current;

      const ids = toIdSet(current.completedTypes);
      if (status === "completed") ids.add(String(typeId));
      else ids.delete(String(typeId));

      return { ...current, completedTypes: [...ids] };
    });

  // Marks one type of this subscription completed, or puts it back in progress.
  const moveType = async (typeId, status) => {
    if (!subscription) return;

    const wasCompleted = toIdSet(subscription.completedTypes).has(
      String(typeId)
    );
    if (wasCompleted === (status === "completed")) return;

    // Shown at once. A load that is still on its way must not undo it.
    requestRef.current += 1;
    pendingMovesRef.current += 1;
    setTypeLocally(typeId, status);

    try {
      await axios.patch(
        `${process.env.REACT_APP_API_URL}/api/v1/subscriptions/${subscriptionId}/types/${typeId}/status`,
        { status }
      );
    } catch (error) {
      console.log(error);
      setTypeLocally(typeId, wasCompleted ? "completed" : "in_progress");
      toast.error(
        error?.response?.data?.message || "Could not update the type!"
      );
    } finally {
      pendingMovesRef.current -= 1;

      // Once every move is saved, show what the server has.
      if (pendingMovesRef.current === 0) {
        loadSubscription();
        setActivityKey((key) => key + 1);
        if (typeof onChanged === "function") onChanged();
      }
    }
  };

  const job = subscription?.job || {};
  const isCompleted = subscription?.progressStatus === "completed";
  const dueStatus = subscription
    ? getStatus(job.deadline, job.billingEnd)
    : "";
  const label = subscription?.data;

  const userName = (value) => {
    if (!value) return "";
    if (typeof value === "object") return value.name || "";
    return users.find((user) => user._id === value)?.name || "";
  };

  const problemNotice = problem ? (
    <p className="mb-3 rounded-md border border-orange-200 bg-orange-50 px-3 py-2 text-sm text-gray-700">
      {problem}
    </p>
  ) : null;

  return (
    <div
      className="fixed inset-0 z-[499] flex items-center justify-center bg-black/30 backdrop-blur-sm px-3 py-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Subscription details"
        className="flex flex-col w-full max-w-5xl max-h-full rounded-xl bg-gray-100 shadow-xl overflow-hidden"
      >
        {/* ---------Header------ */}
        <div className="flex items-start justify-between gap-4 px-4 sm:px-5 py-4 bg-white border-b border-gray-200">
          <div className="min-w-0">
            <div className="flex items-center gap-3 flex-wrap">
              <h2 className="text-lg sm:text-xl font-semibold text-gray-900 break-words">
                {subscription?.clientName || "Subscription"}
              </h2>
              {subscription && (
                <span
                  className={`inline-flex items-center gap-[6px] rounded-full px-3 py-[3px] text-[12px] font-medium ${
                    isCompleted
                      ? "bg-green-100 text-green-700"
                      : "bg-blue-100 text-blue-700"
                  }`}
                >
                  <span
                    className={`w-[7px] h-[7px] rounded-full ${
                      isCompleted ? "bg-green-500" : "bg-blue-500"
                    }`}
                  />
                  {isCompleted ? "Completed" : "In-Progress"}
                </span>
              )}
            </div>
            {subscription?.companyName && (
              <p className="mt-[2px] text-sm text-gray-500 break-words">
                {subscription.companyName}
              </p>
            )}
            <TypeChips
              types={subscription?.subscriptionTypes}
              completedIds={subscription?.completedTypes}
              className="mt-2"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {subscription && isCompleted && scope.markInProgress && (
              <button
                type="button"
                disabled={acting}
                onClick={() => runAction(onMarkInProgress)}
                title="Move this subscription back to In-Progress"
                className="flex items-center gap-2 h-[2.2rem] px-3 rounded-md border border-gray-300 bg-white text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {acting ? (
                  <TbLoader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <FaUndo className="h-3.5 w-3.5" />
                )}
                Undo Complete
              </button>
            )}

            {subscription && !isCompleted && scope.markCompleted && (
              <button
                type="button"
                disabled={acting}
                onClick={() => runAction(onMarkCompleted)}
                className="flex items-center gap-2 h-[2.2rem] px-3 rounded-md bg-green-600 text-sm text-white hover:bg-green-700 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {acting ? (
                  <TbLoader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <FaRegCircleCheck className="h-4 w-4" />
                )}
                Mark Completed
              </button>
            )}

            {subscription && scope.edit && typeof onEdit === "function" && (
              <button
                type="button"
                onClick={() => onEdit(subscriptionId)}
                className="flex items-center gap-2 h-[2.2rem] px-3 rounded-md border border-gray-300 bg-white text-sm text-gray-700 hover:bg-gray-50"
              >
                <AiOutlineEdit className="h-4 w-4 text-cyan-600" />
                Edit
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              title="Close"
              aria-label="Close"
              className="p-1 rounded-md bg-gray-50 border hover:shadow-md hover:bg-gray-100"
            >
              <IoClose className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* ---------Tabs------ */}
        <div
          role="tablist"
          aria-label="Subscription sections"
          className="flex gap-5 px-4 sm:px-5 bg-white border-b border-gray-200"
        >
          {TABS.map(({ key, label: tabLabel }) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={`-mb-px border-b-2 py-2 text-sm font-medium transition-colors ${
                tab === key
                  ? "border-orange-500 text-gray-900"
                  : "border-transparent text-gray-500 hover:text-gray-800"
              }`}
            >
              {tabLabel}
            </button>
          ))}
        </div>

        {/* ---------Body------ */}
        {/* The Details tab gives the popup its height, also while the Activity
            tab covers it: switching tabs never resizes or moves the popup. */}
        <div className="relative flex flex-1 flex-col min-h-[min(22rem,50vh)]">
          <div
            role="tabpanel"
            aria-label="Details"
            aria-hidden={tab !== "details"}
            className={`flex-1 min-h-0 overflow-y-auto px-4 sm:px-5 py-4 ${
              tab === "details" ? "" : "invisible"
            }`}
          >
            {problemNotice}

            {loading && !subscription && (
              <div className="flex items-center justify-center py-16">
                <Loader />
              </div>
            )}

            {subscription && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                <Section title="Types" className="md:col-span-2" list={false}>
                  <TypeBoard
                    types={subscription.subscriptionTypes}
                    completedIds={subscription.completedTypes}
                    canComplete={scope.markCompleted}
                    canReopen={scope.markInProgress}
                    onMove={moveType}
                    onDraggingChange={setDraggingType}
                  />
                </Section>

                <Section title="Subscription">
                  <Row label="Departments">{job.jobName}</Row>
                  <Row label="Subscription">{subscription.subscription}</Row>
                  <Row label="Status">
                    <span
                      className={`inline-block rounded-full px-3 py-[2px] text-[12px] text-white ${
                        dueStatus === "Due"
                          ? "bg-green-500"
                          : dueStatus === "Overdue"
                          ? "bg-red-500"
                          : "bg-gray-400"
                      }`}
                    >
                      {dueStatus}
                    </span>
                  </Row>
                  <Row label="Job Status">{subscription.status}</Row>
                  <Row label="Billing Start">{formatDate(job.billingStart)}</Row>
                  <Row label="Billing End">{formatDate(job.billingEnd)}</Row>
                  <Row label="Deadline">{formatDate(job.deadline)}</Row>
                  <Row label="Time">
                    {getDuration(job.billingStart, job.billingEnd)}
                  </Row>
                  <Row label="Payment Date">
                    {formatDate(subscription.paymentDate)}
                  </Row>
                  <Row label="Fee">{job.fee}</Row>
                  <Row label="Hours">{job.hours}</Row>
                  <Row label="Assign">{job.jobHolder}</Row>
                  <Row label="Owner">{job.lead}</Row>
                  <Row label="POC">
                    {label?.name ? (
                      <span
                        className="inline-block rounded-md px-2 py-[2px] text-[12px]"
                        style={{
                          background: label.color || "#e5e7eb",
                          color: getReadableTextColor(label.color || "#e5e7eb"),
                        }}
                      >
                        {label.name}
                      </span>
                    ) : null}
                  </Row>
                  <Row label="Source">{subscription.source}</Row>
                  {isCompleted && (
                    <>
                      <Row label="Completed At">
                        {formatDate(subscription.completedAt)}
                      </Row>
                      <Row label="Completed By">
                        {userName(subscription.completedBy)}
                      </Row>
                    </>
                  )}
                </Section>

                <div className="flex flex-col gap-4">
                  <Section title="Client">
                    <Row label="Client Name">{subscription.clientName}</Row>
                    <Row label="Company Name">{subscription.companyName}</Row>
                    <Row label="Reg Number">{subscription.regNumber}</Row>
                    {isAdmin(auth) && (
                      <Row label="Email">{subscription.email}</Row>
                    )}
                    <Row label="Client Type">{subscription.clientType}</Row>
                    <Row label="Partner">{subscription.partner}</Row>
                    <Row label="Country">{subscription.country}</Row>
                    <Row label="Hours">{subscription.totalHours}</Row>
                    <Row label="Fee">{subscription.fee}</Row>
                    <Row label="Date">{formatDate(subscription.currentDate)}</Row>
                  </Section>

                  <Section title="Login Information">
                    <LoginRow
                      label="CT"
                      user={subscription.ctLogin}
                      password={subscription.ctPassword}
                    />
                    <LoginRow
                      label="PYE"
                      user={subscription.pyeLogin}
                      password={subscription.pyePassword}
                    />
                    <LoginRow
                      label="TR"
                      user={subscription.trLogin}
                      password={subscription.trPassword}
                    />
                    <LoginRow
                      label="VAT"
                      user={subscription.vatLogin}
                      password={subscription.vatPassword}
                    />
                  </Section>

                  <Section title="Tax Number">
                    <Row label="Authentication Code">{subscription.authCode}</Row>
                    <Row label="UTR">{subscription.utr}</Row>
                  </Section>
                </div>

                <Section title="Note" className="md:col-span-2" list={false}>
                  <div className="px-3 py-2 text-sm text-gray-900 whitespace-pre-wrap break-words">
                    {subscription.note || (
                      <span className="text-gray-300">-</span>
                    )}
                  </div>
                </Section>
              </div>
            )}
          </div>

          {tab === "activity" && (
            <div
              role="tabpanel"
              aria-label="Activity"
              className="absolute inset-0 overflow-y-auto px-4 sm:px-5 py-4"
            >
              {problemNotice}
              <div className="rounded-lg border border-gray-200 bg-white px-4 py-4">
                <SubscriptionActivity
                  subscriptionId={subscriptionId}
                  refreshKey={refreshKey + activityKey}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
