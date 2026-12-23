// mail/thread/useFollowUp.js
// State and actions for one thread's email automation. Shared by the thread header
// popover (FollowUpControl) and the admin panel's editor.
import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { useSelector } from "react-redux";
import { isAdmin } from "../../../utlis/checkPermission";
import { confirmAlert } from "../shared/ui/Swal";

export const FOLLOWUP_API = `${process.env.REACT_APP_API_URL}/api/v1/gmail/followups`;

// same key the reply selector uses, so a new schedule starts with the project you already picked there
const PROJECT_KEY = "ai_selected_project";
const savedProject = (companyName = "") => {
  try {
    const saved = localStorage.getItem(`${PROJECT_KEY}-${companyName.toLowerCase()}`);
    const p = saved ? JSON.parse(saved) : null;
    return p?._id ? p : null;
  } catch {
    return null;
  }
};

const DEFAULT_FORM = {
  autoReply: false,
  autoFollowUp: true,
  requireApproval: false,
  frequencyDays: 5,
  maxFollowUps: 3,
  startDate: "",
  sendTime: "09:00",
  timezone: "Asia/Karachi",
  customInstructions: "",
  project: null, // { _id, name, companyName }
  signatureId: "", // signatures module; "" = none, the AI writes its own sign-off
};

const STATUS_TOAST = {
  pause: "Automation paused",
  resume: "Automation resumed",
  cancel: "Automation stopped",
};

export const isLiveSchedule = (s) => !!s && ["active", "paused"].includes(s.status);

// onChanged(schedule): called after a successful save / pause / resume / stop
export function useFollowUp({ companyName, threadId, onChanged }) {
  const me = useSelector((state) => state.auth.auth?.user);

  const [schedule, setSchedule] = useState(null);
  const [pending, setPending] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyAction, setBusyAction] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [form, setForm] = useState(DEFAULT_FORM);
  const [showProjects, setShowProjects] = useState(false);
  const [projectMissing, setProjectMissing] = useState(false);
  const [savedSignature, setSavedSignature] = useState(null); // { _id, name } as stored on the server
  const [signatureMissing, setSignatureMissing] = useState(false);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  const load = useCallback(async () => {
    if (!companyName || !threadId) return;
    try {
      const { data } = await axios.get(FOLLOWUP_API, { params: { companyName, threadId } });
      setSchedule(data.schedule);
      setPending(data.pending || 0);
      setProjectMissing(!!data.projectMissing);
      setSavedSignature(data.signature || null);
      setSignatureMissing(!!data.signatureMissing);
      if (data.schedule) {
        const s = data.schedule;
        setForm({
          autoReply: !!s.autoReply,
          autoFollowUp: !!s.autoFollowUp,
          requireApproval: s.requireApproval !== false,
          frequencyDays: s.frequencyDays ?? 5,
          maxFollowUps: s.maxFollowUps ?? 3,
          startDate: s.startDate || "",
          sendTime: s.sendTime || "09:00",
          timezone: s.timezone || DEFAULT_FORM.timezone,
          customInstructions: s.customInstructions || "",
          project: data.project
            ? { _id: data.project._id, name: data.project.name, companyName: data.project.companyName }
            : null,
          signatureId: data.signature?._id || "",
        });
      } else {
        setForm({ ...DEFAULT_FORM, project: savedProject(companyName) });
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [companyName, threadId]);

  useEffect(() => {
    load();
  }, [load]);

  const live = isLiveSchedule(schedule);

  // The creator approves the drafts and, with admins, is the only one who can change a
  // running automation. Starting one makes you its creator.
  const creatorName = schedule?.createdByName || "";
  const isCreator = !!schedule?.createdBy && String(schedule.createdBy) === String(me?.id);
  const canManage = !live || isCreator || isAdmin(me);
  const willBeMine = !live || !schedule.createdBy || isCreator;
  const creatorPossessive = creatorName ? `${creatorName}'s` : "the creator's";

  // true when the request went through
  const save = async () => {
    if (!canManage) return false;
    setSaving(true);
    try {
      const { project, ...rest } = form; // send the id, not the whole object
      const { data } = await axios.post(FOLLOWUP_API, {
        companyName,
        threadId,
        ...rest,
        projectId: project?._id || null,
        signatureId: form.signatureId || null,
      });
      setSchedule(data.schedule);
      setProjectMissing(false);
      setSignatureMissing(false);
      toast.success(live ? "Automation updated" : "Automation started");
      onChanged?.(data.schedule);
      return true;
    } catch (e) {
      toast.error(e.response?.data?.message || "Failed to save");
      // refused because it is someone else's, or it changed under us: show what is really there
      if ([403, 409].includes(e.response?.status)) load();
      return false;
    } finally {
      setSaving(false);
    }
  };

  // action: "pause" | "resume" | "cancel". true when the request went through.
  const act = async (action) => {
    if (!canManage || busyAction) return false;

    if (action === "cancel") {
      setConfirming(true);
      const { isConfirmed } = await confirmAlert({
        type: "warning",
        title: "Stop this automation?",
        text: "No more automatic emails will be sent on this thread, and drafts waiting for approval are discarded.",
        confirmText: "Stop automation",
        cancelText: "Keep it",
      });
      setConfirming(false);
      if (!isConfirmed) return false;
    }

    setBusyAction(action);
    try {
      const { data } = await axios.post(`${FOLLOWUP_API}/status`, { companyName, threadId, action });
      setSchedule(data.schedule);
      if (action === "cancel") setPending(0);
      toast.success(STATUS_TOAST[action] || "Updated");
      onChanged?.(data.schedule);
      return true;
    } catch (e) {
      toast.error(e.response?.data?.message || "Failed");
      if ([403, 409].includes(e.response?.status)) load();
      return false;
    } finally {
      setBusyAction("");
    }
  };

  return {
    companyName,
    schedule,
    pending,
    loading,
    saving,
    busyAction,
    confirming,
    form,
    set,
    showProjects,
    setShowProjects,
    projectMissing,
    savedSignature,
    signatureMissing,
    live,
    creatorName,
    creatorPossessive,
    isCreator,
    canManage,
    willBeMine,
    load,
    save,
    act,
  };
}
