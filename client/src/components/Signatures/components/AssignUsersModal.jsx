import { useMemo, useState } from "react";
import { Icon } from "./Icon";
import { UserPicker, mergeUsers } from "./UserPicker";

// Quick "who can use this signature" dialog, opened from a signature card
export function AssignUsersModal({ sig, users, usersLoading, onSave, onClose, saving }) {
  const [selected, setSelected] = useState(() =>
    (sig.assignedUsers || []).map((u) => String(u?._id || u)),
  );
  const options = useMemo(() => mergeUsers(users, sig.assignedUsers), [users, sig.assignedUsers]);

  return (
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center p-6"
      style={{ background: "rgba(0,0,0,0.6)", backdropFilter: "blur(8px)" }}
    >
      <div
        role="dialog"
        aria-label="Assign users"
        className="w-full max-w-[460px] bg-white rounded-xl border border-black/10 shadow-[0_32px_80px_rgba(0,0,0,0.22)] overflow-hidden font-google"
      >
        <div className="px-5 py-4 flex items-center gap-3 border-b border-black/5 bg-[#fafafa]">
          <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-orange-600/10 text-orange-600">
            <Icon name="users" size={15} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="font-semibold text-[15px] text-[#111]">Assign users</div>
            <div className="text-[12px] text-slate-500 truncate">{sig.name}</div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex items-center justify-center w-8 h-8 rounded-lg text-[#888] hover:bg-black/5"
          >
            <Icon name="x" size={16} />
          </button>
        </div>

        <div className="p-5">
          <p className="text-[12.5px] text-slate-500 mb-3 leading-snug">
            Only the selected users see this signature and can attach it to their emails.
            With nobody selected, only admins see it.
          </p>
          <UserPicker
            users={options}
            value={selected}
            onChange={setSelected}
            loading={usersLoading}
            maxHeight={300}
          />
        </div>

        <div className="px-5 py-4 flex justify-end gap-3 border-t border-black/5 bg-[#fafafa]">
          <button
            type="button"
            onClick={onClose}
            className="border border-[#e0e0e0] rounded-[10px] text-[#555] text-[13px] font-medium px-5 py-2 hover:bg-[#f5f5f5]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onSave(selected)}
            disabled={saving}
            className="flex items-center gap-1.5 rounded-[10px] text-[13px] font-semibold px-5 py-2 text-white bg-orange-600 hover:bg-orange-700 disabled:bg-[#f0f0f0] disabled:text-[#bbb] disabled:cursor-not-allowed"
          >
            <Icon name="save" size={14} />
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}
