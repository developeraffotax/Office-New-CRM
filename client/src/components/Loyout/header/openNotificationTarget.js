import { setFilterId } from "../../../redux/slices/authSlice";
import { openModal } from "../../../redux/slices/globalModalSlice";

// Single source of truth for "where does a notification take the user".
// Used by the notification panel AND the Chrome (OS) popup, so both behave the same.
//
// onClose: called when the panel should close (not called when opening in a new tab,
//          matching the panel's original behaviour).
export const openNotificationTarget = (
  item,
  { dispatch, navigate, isNewTab = false, onClose = () => {} }
) => {
  if (!item) return;

  // Ticket
  if (item.entityType === "ticket") {
    dispatch(openModal({ modal: "ticket", data: { ticketId: item.taskId } }));
    onClose();
    return;
  }

  // Job
  if (item.entityType === "job" && item.type !== "job_assigned") {
    dispatch(openModal({ modal: "job", data: { clientId: item.taskId } }));
    onClose();
    return;
  }

  // Task
  if (item.entityType === "task") {
    dispatch(openModal({ modal: "task", data: { taskId: item.taskId } }));
    onClose();
    return;
  }

  // Mailbox / WhatsApp / Lead → direct link
  if (
    item.entityType === "mailbox" ||
    item.entityType === "whatsapp" ||
    item.entityType === "lead"
  ) {
    const url = `${item.redirectLink}`;

    if (isNewTab) {
      window.open(url, "_blank");
      return;
    }

    onClose();
    return navigate(url);
  }

  // Default behaviour
  const url = `${item.redirectLink}?comment_taskId=${item.taskId}`;

  if (isNewTab) {
    window.open(url, "_blank");
    return;
  }

  navigate(url);
  dispatch(setFilterId(item.taskId));
  onClose();
};
