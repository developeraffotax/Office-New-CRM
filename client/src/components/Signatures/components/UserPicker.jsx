import { useMemo, useState } from "react";
import { Icon } from "./Icon";

const idOf = (u) => String(u?._id || u?.id || u || "");

const initials = (name = "") =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || "")
    .join("") || "?";

// Small round picture; falls back to the user's initials
export function UserAvatar({ user, size = 24 }) {
  const style = { width: size, height: size, fontSize: Math.max(9, Math.round(size * 0.4)) };

  return user?.avatar ? (
    <img
      src={user.avatar}
      alt=""
      style={style}
      className="rounded-full object-cover shrink-0 ring-2 ring-white bg-slate-100"
    />
  ) : (
    <span
      style={style}
      className="rounded-full shrink-0 ring-2 ring-white bg-orange-100 text-orange-700 font-semibold inline-flex items-center justify-center"
    >
      {initials(user?.name)}
    </span>
  );
}

// Users already assigned (they may be inactive now, so missing from the active list)
// are kept in the options, otherwise they could never be removed.
export function mergeUsers(activeUsers = [], assigned = []) {
  const seen = new Set(activeUsers.map(idOf));
  const extra = assigned
    .filter((u) => u && typeof u === "object" && !seen.has(idOf(u)))
    .map((u) => ({ ...u, inactive: true }));
  return [...activeUsers, ...extra];
}

/**
 * Searchable checklist of users.
 * Props: users, value (array of user ids), onChange(ids), loading, maxHeight
 */
export function UserPicker({ users = [], value = [], onChange, loading = false, maxHeight = 260 }) {
  const [query, setQuery] = useState("");
  const selected = useMemo(() => new Set(value.map(String)), [value]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) => u.name?.toLowerCase().includes(q) || u.email?.toLowerCase().includes(q),
    );
  }, [users, query]);

  const toggle = (id) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onChange([...next]);
  };

  // "Select all" and "Clear" act on what the search is showing
  const visibleIds = visible.map(idOf);
  const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selected.has(id));

  const selectVisible = () => onChange([...new Set([...selected, ...visibleIds])]);
  const clearVisible = () => {
    const hide = new Set(visibleIds);
    onChange([...selected].filter((id) => !hide.has(id)));
  };

  return (
    <div className="font-google">
      <div className="relative">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">
          <Icon name="search" size={13} />
        </span>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search users…"
          aria-label="Search users"
          className="w-full h-9 pl-8 pr-3 text-[13px] rounded-lg border border-slate-200 outline-none focus:border-orange-500 bg-white"
        />
      </div>

      <div className="flex items-center justify-between mt-2 mb-1 px-0.5 text-[12px]">
        <span className="text-slate-500">
          {selected.size} selected
        </span>
        <span className="flex items-center gap-3">
          <button
            type="button"
            onClick={selectVisible}
            disabled={!visibleIds.length || allVisibleSelected}
            className="font-medium text-orange-600 hover:underline disabled:text-slate-300 disabled:no-underline disabled:cursor-default"
          >
            Select all
          </button>
          <button
            type="button"
            onClick={clearVisible}
            disabled={!visibleIds.some((id) => selected.has(id))}
            className="font-medium text-slate-500 hover:underline disabled:text-slate-300 disabled:no-underline disabled:cursor-default"
          >
            Clear
          </button>
        </span>
      </div>

      <div
        className="overflow-y-auto rounded-lg border border-slate-200 bg-white divide-y divide-slate-100"
        style={{ maxHeight }}
      >
        {loading ? (
          <div className="py-6 text-center text-[13px] text-slate-400">Loading users…</div>
        ) : visible.length === 0 ? (
          <div className="py-6 text-center text-[13px] text-slate-400">
            {query ? "No users match your search" : "No users found"}
          </div>
        ) : (
          visible.map((u) => {
            const id = idOf(u);
            const checked = selected.has(id);
            return (
              <label
                key={id}
                className={`flex items-center gap-2.5 px-3 py-2 cursor-pointer transition-colors ${
                  checked ? "bg-orange-50/60" : "hover:bg-slate-50"
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggle(id)}
                  className="h-4 w-4 accent-orange-600 cursor-pointer"
                />
                <UserAvatar user={u} size={26} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-medium text-slate-800 truncate">
                    {u.name || "Unnamed user"}
                    {u.inactive && (
                      <span className="ml-1.5 text-[10px] font-semibold uppercase tracking-wide text-amber-600">
                        Inactive
                      </span>
                    )}
                  </span>
                  {u.email && (
                    <span className="block text-[11px] text-slate-400 truncate">{u.email}</span>
                  )}
                </span>
              </label>
            );
          })
        )}
      </div>
    </div>
  );
}
