import { useState, useRef, useEffect, useMemo } from "react";
import { Icon } from "./Icon";
import { VisualEditor } from "./VisualEditor";
import { UserAvatar, UserPicker, mergeUsers } from "./UserPicker";

const TABS = [
  { id: "visual", label: "Visual", icon: "pen" },
  { id: "code", label: "Code", icon: "code" },
  { id: "preview", label: "Preview", icon: "eye" },
];

// sig     = the signature being edited (null for a new one)
// initial = starting values for a new signature (used by "Duplicate")
export function EditorModal({ sig, initial, users = [], usersLoading = false, onSave, onClose, saving }) {
  const base = sig || initial || null;

  const [name,      setName]      = useState(base?.name || "");
  const [company, setCompany] = useState(base?.company || "");
  const [html,      setHtml]      = useState(base?.html || "");
  const [tagsInput, setTagsInput] = useState(base?.tags?.join(", ") || "");
  const [isDefault, setIsDefault] = useState(base?.is_default || false);
  const [assigned,  setAssigned]  = useState(() =>
    (base?.assignedUsers || []).map((u) => String(u?._id || u)),
  );
  const [pickerOpen, setPickerOpen] = useState(false);
  const [tab,       setTab]       = useState("visual");
  const textareaRef               = useRef();
  const pickerRef                 = useRef(null);

  // Users already on the signature stay in the list even if they are inactive now
  const userOptions = useMemo(
    () => mergeUsers(users, base?.assignedUsers),
    [users, base?.assignedUsers],
  );
  const assignedUsers = useMemo(() => {
    const byId = new Map(userOptions.map((u) => [String(u._id), u]));
    return assigned.map((id) => byId.get(id)).filter(Boolean);
  }, [assigned, userOptions]);

  // Close the user list when clicking anywhere else
  useEffect(() => {
    if (!pickerOpen) return;
    const handle = (e) => {
      if (!pickerRef.current?.contains(e.target)) setPickerOpen(false);
    };
    document.addEventListener("mousedown", handle);
    return () => document.removeEventListener("mousedown", handle);
  }, [pickerOpen]);

  const handleSave = () => {
    onSave({
      name,
      html,
      company,
      is_default: isDefault,
      assignedUsers: assigned });
  };

  const disabled = saving || !name.trim() || !html.trim() || !company;

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center p-6"
         style={{ background: "rgba(0,0,0,0.6)", backdropFilter: "blur(8px)" }}>
      <div
        className="w-full max-w-[840px] max-h-[90vh] flex flex-col overflow-hidden font-google"
        style={{
          background: "#ffffff",
          borderRadius: "12px",
          border: "1px solid rgba(0,0,0,0.08)",
          boxShadow: "0 32px 80px rgba(0,0,0,0.22), 0 0 0 1px rgba(255,255,255,0.5) inset",
        }}
      >
        {/* Modal Header */}
        <div
          className="px-6 py-4 flex items-center gap-3"
          style={{
            borderBottom: "1px solid rgba(0,0,0,0.06)",
            background: "linear-gradient(to bottom, #fafafa, #f5f5f5)",
          }}
        >
          <div
            className="flex items-center justify-center w-8 h-8 rounded-lg"
            style={{ background: "rgba(234,88,12,0.1)" }}
          >
            <Icon name={sig ? "edit" : "plus"} size={15} style={{ color: "#ea580c" }} />
          </div>
          <span className="flex-1 font-semibold text-[15px]" style={{ color: "#111", letterSpacing: "-0.01em" }}>
            {sig ? "Edit Signature" : initial ? "Duplicate Signature" : "New Signature"}
          </span>
          <button
            onClick={onClose}
            className="flex items-center justify-center w-8 h-8 rounded-lg transition-all"
            style={{
              background: "transparent",
              border: "none",
              cursor: "pointer",
              color: "#888",
            }}
            onMouseEnter={e => e.currentTarget.style.background = "rgba(0,0,0,0.06)"}
            onMouseLeave={e => e.currentTarget.style.background = "transparent"}
          >
            <Icon name="x" size={16} />
          </button>
        </div>

        {/* Form Body */}
        <div className="p-6 overflow-y-auto flex-1 flex flex-col gap-5">

          {/* Row: Name + Company + Default */}
          <div className="flex gap-4 items-start">

            {/* Signature Name */}
            <div className="flex-1 flex flex-col gap-1.5">
              <label style={{ fontSize: "11px", fontWeight: 600, color: "#888", letterSpacing: "0.07em", textTransform: "uppercase" }}>
                Signature Name
              </label>
              <input
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="e.g. Sales Team Footer"
                style={{
                  width: "100%",
                  background: "#f8f8f8",
                  border: "1px solid #e8e8e8",
                  borderRadius: "10px",
                  color: "#111",
                  fontSize: "13.5px",
                  padding: "10px 14px",
                  outline: "none",
                  boxSizing: "border-box",
                  transition: "border-color 0.15s, box-shadow 0.15s",
                  fontFamily: "inherit",
                }}
                onFocus={e => {
                  e.target.style.borderColor = "#ea580c";
                  e.target.style.boxShadow = "0 0 0 3px rgba(234,88,12,0.1)";
                  e.target.style.background = "#fff";
                }}
                onBlur={e => {
                  e.target.style.borderColor = "#e8e8e8";
                  e.target.style.boxShadow = "none";
                  e.target.style.background = "#f8f8f8";
                }}
              />
            </div>

            {/* Company Toggle */}
            <div className="flex flex-col gap-1.5">
              <label style={{ fontSize: "11px", fontWeight: 600, color: "#888", letterSpacing: "0.07em", textTransform: "uppercase" }}>
                Company
              </label>
              <div
                style={{
                  display: "flex",
                  padding: "3px",
                  background: "#f0f0f0",
                  borderRadius: "10px",
                  border: "1px solid #e8e8e8",
                  gap: "2px",
                }}
              >
                {["affotax", "outsource"].map((c) => (
                  <button
                    key={c}
                    onClick={() => setCompany(c)}
                    style={{
                      padding: "6px 14px",
                      borderRadius: "8px",
                      fontSize: "12px",
                      fontWeight: 600,
                      textTransform: "capitalize",
                      border: "none",
                      cursor: "pointer",
                      transition: "all 0.15s",
                      letterSpacing: "-0.01em",
                      ...(company === c
                        ? { background: "#fff", color: "#111", boxShadow: "0 1px 3px rgba(0,0,0,0.1)" }
                        : { background: "transparent", color: "#999" }),
                    }}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>

            {/* Default Toggle */}
            <div className="flex flex-col gap-1.5">
              <label style={{ fontSize: "11px", fontWeight: 600, color: "#888", letterSpacing: "0.07em", textTransform: "uppercase" }}>
                Default
              </label>
              <div
                className="flex items-center gap-2 cursor-pointer"
                style={{ paddingTop: "8px" }}
                onClick={() => setIsDefault(v => !v)}
              >
                <div
                  style={{
                    width: "38px",
                    height: "22px",
                    borderRadius: "11px",
                    position: "relative",
                    transition: "background 0.2s",
                    background: isDefault ? "#ea580c" : "#d1d1d1",
                    cursor: "pointer",
                    flexShrink: 0,
                  }}
                >
                  <div
                    style={{
                      position: "absolute",
                      top: "3px",
                      left: isDefault ? "19px" : "3px",
                      width: "16px",
                      height: "16px",
                      borderRadius: "50%",
                      background: "#fff",
                      transition: "left 0.2s",
                      boxShadow: "0 1px 3px rgba(0,0,0,0.2)",
                    }}
                  />
                </div>
                <span style={{ fontSize: "12.5px", color: isDefault ? "#ea580c" : "#999", fontWeight: 500, transition: "color 0.2s", userSelect: "none" }}>
                  {isDefault ? "Yes" : "No"}
                </span>
              </div>
            </div>
          </div>

          {/* Assigned users */}
          <div className="flex flex-col gap-1.5">
            <label style={{ fontSize: "11px", fontWeight: 600, color: "#888", letterSpacing: "0.07em", textTransform: "uppercase" }}>
              Assigned users
            </label>
            <div ref={pickerRef} className="relative">
              <div
                role="button"
                tabIndex={0}
                aria-expanded={pickerOpen}
                aria-label="Assigned users"
                onClick={() => setPickerOpen(v => !v)}
                onKeyDown={e => {
                  if (e.target !== e.currentTarget) return;
                  if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setPickerOpen(v => !v); }
                }}
                className="flex flex-wrap items-center gap-1.5 cursor-pointer"
                style={{
                  minHeight: "42px",
                  background: "#f8f8f8",
                  border: `1px solid ${pickerOpen ? "#ea580c" : "#e8e8e8"}`,
                  borderRadius: "10px",
                  padding: "6px 10px",
                  transition: "border-color 0.15s",
                }}
              >
                {assignedUsers.length === 0 ? (
                  <span style={{ fontSize: "13px", color: "#999", padding: "0 4px" }}>
                    Nobody yet — only admins see this signature
                  </span>
                ) : (
                  assignedUsers.map(u => (
                    <span
                      key={u._id}
                      className="inline-flex items-center gap-1.5 bg-white border border-[#e4e2dc] rounded-full pl-0.5 pr-1 py-0.5 text-[12px] text-[#333]"
                    >
                      <UserAvatar user={u} size={20} />
                      <span className="max-w-[140px] truncate">{u.name}</span>
                      <button
                        type="button"
                        aria-label={`Remove ${u.name}`}
                        title="Remove"
                        onClick={e => {
                          e.stopPropagation();
                          setAssigned(list => list.filter(id => id !== String(u._id)));
                        }}
                        className="flex items-center justify-center w-4 h-4 rounded-full text-[#999] hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Icon name="x" size={10} />
                      </button>
                    </span>
                  ))
                )}
                <span className="ml-auto flex items-center gap-1 text-[12px] font-semibold text-orange-600 pl-2">
                  <Icon name="users" size={13} />
                  {pickerOpen ? "Done" : assignedUsers.length ? "Change" : "Assign"}
                </span>
              </div>

              {pickerOpen && (
                <div
                  className="absolute left-0 right-0 z-20 mt-1.5 p-3 bg-white rounded-xl border border-[#e4e2dc]"
                  style={{ boxShadow: "0 16px 40px rgba(0,0,0,0.16)" }}
                >
                  <UserPicker
                    users={userOptions}
                    value={assigned}
                    onChange={setAssigned}
                    loading={usersLoading}
                    maxHeight={240}
                  />
                </div>
              )}
            </div>
            <span style={{ fontSize: "11.5px", color: "#999" }}>
              Only these users see this signature and can attach it to their emails.
            </span>
          </div>

          {/* Visual / Code / Preview tabs */}
          <div className="flex flex-col gap-3">
            {/* Tab bar */}
            <div style={{ display: "flex", gap: "4px" }}>
              {TABS.map(({ id: t, label, icon }) => (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                    padding: "7px 14px",
                    borderRadius: "9px",
                    fontSize: "12px",
                    fontWeight: 600,
                    cursor: "pointer",
                    transition: "all 0.15s",
                    letterSpacing: "-0.01em",
                    ...(tab === t
                      ? {
                          background: "#111",
                          color: "#fff",
                          border: "1px solid #111",
                        }
                      : {
                          background: "transparent",
                          color: "#888",
                          border: "1px solid #e8e8e8",
                        }),
                  }}
                >
                  <Icon name={icon} size={12} />
                  {label}
                </button>
              ))}
            </div>

            {/* Tab content */}
            {tab === "visual" ? (
              <VisualEditor value={html} onChange={setHtml} height={400} />
            ) : tab === "code" ? (
              <textarea
                ref={textareaRef}
                value={html}
                onChange={e => setHtml(e.target.value)}
                 
                placeholder="Paste your HTML signature here…"
                style={{
                  width: "100%",
                  
                  background: "#fff",
                  border: "1px solid #222",
                  borderRadius: "12px",
                  
                  
                  fontSize: "12px",
                  padding: "16px",
                  outline: "none",
                  boxSizing: "border-box",
                  lineHeight: "1.7",
                  resize: "vertical",
                  height: "500px",
                  transition: "border-color 0.15s",
                }}
                onFocus={e => e.target.style.borderColor = "#ea580c"}
                onBlur={e => e.target.style.borderColor = "#222"}
              />
            ) : (
              <div
                style={{
                  border: "1px solid #e8e8e8",
                  borderRadius: "12px",
                  background: "#fff",
                  minHeight: "500px",
                  padding: "20px",
                  overflow: "auto",
                }}
              >
                {html ? (
                  <div dangerouslySetInnerHTML={{ __html: html }} />
                ) : (
                  <span style={{ color: "#bbb", fontSize: "13px", fontFamily: "monospace" }}>
                    Nothing to preview yet…
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div
          className="px-6 py-4 flex justify-end gap-3"
          style={{
            borderTop: "1px solid rgba(0,0,0,0.06)",
            background: "linear-gradient(to top, #fafafa, #f5f5f5)",
          }}
        >
          <button
            onClick={onClose}
            style={{
              background: "transparent",
              border: "1px solid #e0e0e0",
              borderRadius: "10px",
              color: "#555",
              cursor: "pointer",
              fontSize: "13px",
              fontWeight: 500,
              padding: "9px 20px",
              transition: "all 0.15s",
              fontFamily: "inherit",
            }}
            onMouseEnter={e => { e.currentTarget.style.background = "#f5f5f5"; e.currentTarget.style.borderColor = "#ccc"; }}
            onMouseLeave={e => { e.currentTarget.style.background = "transparent"; e.currentTarget.style.borderColor = "#e0e0e0"; }}
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={disabled}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "7px",
              border: "none",
              borderRadius: "10px",
              padding: "9px 20px",
              fontSize: "13px",
              fontWeight: 600,
              transition: "all 0.15s",
              letterSpacing: "-0.01em",
              fontFamily: "inherit",
              cursor: disabled ? "not-allowed" : "pointer",
              ...(disabled
                ? { background: "#f0f0f0", color: "#bbb" }
                : { background: "#ea580c", color: "#fff" }),
            }}
            onMouseEnter={e => { if (!disabled) e.currentTarget.style.background = "#c2410c"; }}
            onMouseLeave={e => { if (!disabled) e.currentTarget.style.background = "#ea580c"; }}
          >
            <Icon name="save" size={14} />
            {saving ? "Saving…" : "Save Signature"}
          </button>
        </div>
      </div>
    </div>
  );
}