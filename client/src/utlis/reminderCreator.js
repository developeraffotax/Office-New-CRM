// Who to show as a reminder's creator: "you" for the logged-in user's own
// reminders, otherwise the creator's name. Returns null for older reminders
// that have no creator stored, so callers can skip the line.
export const getReminderCreatorLabel = (reminder, currentUserId) => {
  if (!reminder?.createdByName) return null;

  const isOwn =
    !!currentUserId && String(reminder.createdBy) === String(currentUserId);

  return isOwn ? "you" : reminder.createdByName;
};
