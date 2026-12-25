import { useMemo, useState } from "react";
import toast from "react-hot-toast";
import { IoClose } from "react-icons/io5";
import { TbLoader2 } from "react-icons/tb";

const idsOf = (list) => (list || []).map((user) => String(user._id));

function UserChecklist({ title, hint, users, selectedIds, onToggle, onClear }) {
  return (
    <section className="flex flex-col min-h-0 flex-1 border border-gray-200 rounded-xl overflow-hidden">
      <header className="flex items-center justify-between gap-2 px-4 py-2.5 bg-gray-50 border-b border-gray-200">
        <div>
          <h4 className="text-sm font-semibold text-gray-800">{title}</h4>
          <p className="text-[11px] text-gray-500">{hint}</p>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <span className="text-[11px] font-medium text-orange-600 bg-orange-50 border border-orange-200 rounded-full px-2 py-0.5">
            {selectedIds.length} selected
          </span>
          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={onClear}
              className="text-[11px] text-gray-500 hover:text-red-500 underline"
            >
              Clear
            </button>
          )}
        </div>
      </header>

      <ul className="flex-1 overflow-y-auto py-1">
        {users.length === 0 && (
          <li className="px-4 py-6 text-center text-sm text-gray-400 list-none">
            No users found
          </li>
        )}
        {users.map((user) => {
          const id = String(user._id);
          const checked = selectedIds.includes(id);

          return (
            <li key={id} className="list-none m-0">
              <label
                className={`flex items-center gap-3 px-4 py-1.5 text-sm cursor-pointer transition-colors ${
                  checked
                    ? "bg-orange-50/60 text-gray-900"
                    : "text-gray-700 hover:bg-gray-50"
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => onToggle(id)}
                  className="h-4 w-4 accent-orange-600 flex-shrink-0"
                />
                <span className="truncate">{user.name}</span>
              </label>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// Admin popup: pick who can be a job Owner and who can be a job Lead.
export default function OwnerLeadUsersModal({
  users, // every job user: [{ _id, name }]
  ownerUsers,
  leadUsers,
  onSave,
  onClose,
}) {
  const [ownerIds, setOwnerIds] = useState(() => idsOf(ownerUsers));
  const [leadIds, setLeadIds] = useState(() => idsOf(leadUsers));
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);

  // Job users, plus anyone already on a list who is no longer among them
  const allUsers = useMemo(() => {
    const byId = new Map();
    [...(users || []), ...(ownerUsers || []), ...(leadUsers || [])].forEach(
      (user) => {
        const id = String(user._id);
        if (!byId.has(id)) byId.set(id, { _id: id, name: user.name });
      },
    );
    return [...byId.values()];
  }, [users, ownerUsers, leadUsers]);

  const visibleUsers = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return allUsers;
    return allUsers.filter((user) => user.name?.toLowerCase().includes(term));
  }, [allUsers, search]);

  const toggle = (setIds) => (id) =>
    setIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );

  const handleSave = async () => {
    setSaving(true);
    try {
      const data = await onSave({ ownerUsers: ownerIds, leadUsers: leadIds });
      if (data?.success) {
        toast.success("Owner and lead users updated!");
        onClose();
      } else {
        toast.error(data?.message || "Could not save the lists!");
      }
    } catch (error) {
      console.log(error);
      toast.error(error?.response?.data?.message || "Could not save the lists!");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Owner and Lead users"
      className="w-[95%] max-w-3xl max-h-[85vh] bg-white border border-gray-200 rounded-2xl shadow-xl flex flex-col overflow-hidden font-inter"
    >
      <div className="flex items-center justify-between px-5 py-3 border-b border-gray-200">
        <div>
          <h3 className="text-lg font-semibold text-gray-800">
            Owner &amp; Lead Users
          </h3>
          <p className="text-xs text-gray-500">
            Only the users ticked here are offered in the Owner and Lead
            columns of Jobs.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          title="Close"
          className="p-1 rounded-md bg-gray-50 border hover:shadow-md hover:bg-gray-100"
        >
          <IoClose className="h-5 w-5" />
        </button>
      </div>

      <div className="px-5 pt-3">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search users..."
          className="w-full h-9 px-3 text-sm rounded-lg border border-gray-200 bg-gray-50 outline-none focus:border-orange-400 focus:bg-white"
        />
      </div>

      <div className="flex flex-col sm:flex-row gap-3 px-5 py-3 min-h-0 flex-1">
        <UserChecklist
          title="Owner"
          hint="Shown in the Owner column"
          users={visibleUsers}
          selectedIds={ownerIds}
          onToggle={toggle(setOwnerIds)}
          onClear={() => setOwnerIds([])}
        />
        <UserChecklist
          title="Lead"
          hint="Shown in the Lead column"
          users={visibleUsers}
          selectedIds={leadIds}
          onToggle={toggle(setLeadIds)}
          onClear={() => setLeadIds([])}
        />
      </div>

      <div className="flex items-center justify-between gap-3 px-5 py-3 border-t border-gray-200 bg-gray-50">
        <p className="text-[11px] text-gray-500">
          A list with nobody ticked keeps showing every user.
        </p>
        <div className="flex items-center gap-2 flex-shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm rounded-lg border border-gray-200 bg-white text-gray-700 hover:bg-gray-100"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="min-w-[5rem] px-4 py-2 text-sm font-medium rounded-lg text-white bg-orange-500 hover:bg-orange-600 disabled:opacity-60 flex items-center justify-center"
          >
            {saving ? <TbLoader2 className="h-5 w-5 animate-spin" /> : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}
