import React from "react";
import { FaCheck } from "react-icons/fa";

export const DEFAULT_TYPE_COLOR = "#254e7f";

// Black or white, whichever reads better on the given background colour.
export const getReadableTextColor = (hex) => {
  const value = (hex || "").replace("#", "");
  const full =
    value.length === 3
      ? value
          .split("")
          .map((char) => char + char)
          .join("")
      : value.slice(0, 6);

  if (!/^[0-9a-f]{6}$/i.test(full)) return "#ffffff";

  const red = parseInt(full.slice(0, 2), 16);
  const green = parseInt(full.slice(2, 4), 16);
  const blue = parseInt(full.slice(4, 6), 16);
  const brightness = (red * 299 + green * 587 + blue * 114) / 1000;

  return brightness > 160 ? "#111827" : "#ffffff";
};

// The ids in a subscription's `completedTypes`, as a Set of strings.
export const toIdSet = (ids) =>
  new Set(
    (ids || [])
      .map((item) => (item && typeof item === "object" ? item._id : item))
      .filter(Boolean)
      .map(String)
  );

// Subscription types as coloured chips. Entries that are not populated type
// objects (a bare id, or a type that was deleted) are skipped. Types listed
// in `completedIds` get a tick.
export default function TypeChips({
  types,
  completedIds,
  emptyText = "",
  className = "",
}) {
  const list = (types || []).filter((type) => type && type.name);
  const completed = toIdSet(completedIds);

  if (list.length === 0) {
    return emptyText ? (
      <span className="text-gray-400">{emptyText}</span>
    ) : null;
  }

  return (
    <div className={`flex flex-wrap items-center gap-1 ${className}`}>
      {list.map((type) => {
        const color = type.color || DEFAULT_TYPE_COLOR;
        const isCompleted = completed.has(String(type._id));

        return (
          <span
            key={type._id || type.name}
            title={isCompleted ? `${type.name}: completed` : undefined}
            className="inline-flex items-center gap-1 rounded-md px-2 py-[2px] text-[12px] font-medium leading-5 whitespace-nowrap"
            style={{ background: color, color: getReadableTextColor(color) }}
          >
            {isCompleted && (
              <FaCheck className="h-[10px] w-[10px]" aria-label="Completed" />
            )}
            {type.name}
          </span>
        );
      })}
    </div>
  );
}
