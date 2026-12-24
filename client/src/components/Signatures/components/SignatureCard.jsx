import { useState } from "react";
import { Btn } from "./Btn";
import { UserAvatar } from "./UserPicker";

const MAX_AVATARS = 5;

// canManage = admin: sees who the signature is assigned to and can change it.
// Everyone else only previews and copies the signatures assigned to them.
export function SignatureCard({ sig, canManage = false, onEdit, onDelete, onSetDefault, onAssign, onDuplicate }) {
  const [showPreview, setShowPreview] = useState(false);
  const [copied, setCopied] = useState(false);

  const copyHtml = () => {
    navigator.clipboard.writeText(sig.html);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const assigned = (sig.assignedUsers || []).filter((u) => u && typeof u === "object");
  const extra = assigned.length - MAX_AVATARS;

  return (
    <div className=" group relative bg-white font-google border border-slate-200 rounded-2xl overflow-hidden transition-all duration-300 hover:shadow-[0_8px_30px_rgb(0,0,0,0.04)] hover:border-slate-300">

      {/* Header Section */}
      <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-3 mb-1">
            <h3 className="font-semibold text-base text-slate-900 truncate">
              {sig.name}
            </h3>

            {sig.is_default && (
              <span className="inline-flex items-center bg-orange-50 text-orange-700 text-[10px] px-2 py-0.5 rounded-full font-bold tracking-wider uppercase border border-orange-100">
                Default
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 text-sm text-slate-500">
           <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-bold tracking-wider uppercase truncate max-w-[180px]">
  {sig.company}
</span>
            {/* <span className="text-slate-300">•</span>
            <span className="font-mono text-[11px] opacity-70">
              {new Date(sig.updatedAt).toLocaleDateString("en-US", {
                month: "short",
                day: "numeric"
              })}
            </span> */}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-1.5 self-end sm:self-center bg-slate-50 p-1 rounded-xl border border-slate-100">
          <Btn
            icon="copy"
            title={copied ? "Copied!" : "Copy HTML"}
            onClick={copyHtml}
            active={copied}
          />
          <Btn
            icon="eye"
            title="Toggle preview"
            onClick={() => setShowPreview(v => !v)}
            active={showPreview}
          />
          {canManage && (
            <>
              <div className="w-px h-4 bg-slate-200 mx-1" /> {/* Visual Separator */}
              <Btn
                icon={sig.is_default ? "star" : "starOutline"}
                title="Set as default"
                onClick={() => onSetDefault(sig._id)}
                accent={sig.is_default}
              />
              <Btn
                icon="users"
                title="Assign users"
                onClick={() => onAssign(sig)}
              />
              <Btn
                icon="duplicate"
                title="Duplicate"
                onClick={() => onDuplicate(sig)}
              />
              <Btn
                icon="edit"
                title="Edit"
                onClick={() => onEdit(sig)}
              />
              <Btn
                icon="trash"
                title="Delete"
                onClick={() => onDelete(sig)}
                danger
              />
            </>
          )}
        </div>
      </div>

      {/* Who can use this signature (admins only) */}
      {canManage && (
        <button
          type="button"
          onClick={() => onAssign(sig)}
          title="Change who can use this signature"
          className="w-full flex items-center gap-2.5 px-5 py-2.5 border-t border-slate-100 bg-slate-50/60 text-left hover:bg-orange-50/50 transition-colors"
        >
          <span className="text-[10px] font-bold tracking-wider uppercase text-slate-400 shrink-0">
            Assigned to
          </span>
          {assigned.length === 0 ? (
            <span className="text-[12px] font-medium text-amber-600">
              Nobody yet — only admins see it
            </span>
          ) : (
            <>
              <span className="flex gap-1 shrink-0">
                {assigned.slice(0, MAX_AVATARS).map((u) => (
                  <span key={u._id} title={u.name} className="inline-flex">
                    <UserAvatar user={u} size={24} />
                  </span>
                ))}
                {extra > 0 && (
                  <span className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-full bg-slate-200 px-1 text-[10px] font-semibold text-slate-600 ring-2 ring-white">
                    +{extra}
                  </span>
                )}
              </span>
              <span className="min-w-0 truncate text-[12px] text-slate-600">
                {assigned.map((u) => u.name).join(", ")}
              </span>
            </>
          )}
        </button>
      )}

      {/* Modern Preview Area */}
      {showPreview && (
        <div className={`px-5 pb-5 ${canManage ? "pt-5" : ""} animate-in fade-in slide-in-from-top-2 duration-200`}>
          <div className="relative group/canvas">
            <div className="absolute -top-2.5 left-4 px-2 bg-white text-[10px] font-medium text-slate-400 uppercase tracking-widest">
              Live Preview
            </div>
            <div
              className="p-6 border border-slate-100 bg-slate-50/50 rounded-xl overflow-x-auto ring-1 ring-inset ring-slate-900/5"
              dangerouslySetInnerHTML={{ __html: sig.html }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
