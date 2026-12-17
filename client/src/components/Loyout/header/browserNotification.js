// Builds and shows the native Chrome / OS notification (bottom-right on Windows).
// Native notifications can't be styled with CSS, so the "design" is done through
// a clear title, a tidy body, the right icon and sensible behaviour flags.

const APP_ICON = "/faviaconAffo.png";

const ENTITY_META = {
  lead: { emoji: "🎯", label: "Lead" },
  task: { emoji: "✅", label: "Task" },
  job: { emoji: "💼", label: "Job" },
  ticket: { emoji: "🎫", label: "Ticket" },
  mailbox: { emoji: "📧", label: "Inbox" },
  whatsapp: { emoji: "💬", label: "WhatsApp" },
  goal: { emoji: "🏆", label: "Goal" },
  general: { emoji: "🔔", label: "Update" },
};

const MAX_BODY_LENGTH = 220;

const startsWithEmoji = (text) => /^\p{Extended_Pictographic}/u.test(text);

const buildTitle = (notification, meta) => {
  const title = (notification.title || "New notification").trim();
  return startsWithEmoji(title) ? title : `${meta.emoji} ${title}`;
};

// Descriptions are often multi-line template strings with heavy indentation.
// Trim each line, drop blanks, and cap the length so the toast stays readable.
const buildBody = (notification, meta) => {
  const lines = String(notification.description || "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  const context = [notification.companyName, notification.clientName]
    .filter(Boolean)
    .join(" · ");

  let body = lines.join("\n") || "You have a new update";
  if (body.length > MAX_BODY_LENGTH) {
    body = `${body.slice(0, MAX_BODY_LENGTH - 1).trimEnd()}…`;
  }

  const footer = `${meta.label}${context ? ` · ${context}` : ""} · Click to open`;
  return `${body}\n\n${footer}`;
};

export const showBrowserNotification = (notification, onClick) => {
  if (!("Notification" in window) || Notification.permission !== "granted") {
    return null;
  }

  const meta = ENTITY_META[notification.entityType] || ENTITY_META.general;

  try {
    const popup = new Notification(buildTitle(notification, meta), {
      body: buildBody(notification, meta),
      icon: APP_ICON,
      badge: APP_ICON,
      // Same notification arriving twice (e.g. retries) replaces instead of stacking.
      tag: notification._id ? `crm-${notification._id}` : undefined,
      // The app already plays its own sound; avoid a second OS chime.
      silent: true,
      data: { id: notification._id },
    });

    popup.onclick = (event) => {
      event.preventDefault();
      window.focus();
      popup.close();
      onClick?.(notification);
    };

    return popup;
  } catch (err) {
    console.error("Failed to show browser notification:", err);
    return null;
  }
};
