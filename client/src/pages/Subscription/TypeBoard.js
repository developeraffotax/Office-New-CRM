import React from "react";
import { DragDropProvider, useDraggable, useDroppable } from "@dnd-kit/react";
import { FaUndo } from "react-icons/fa";
import { FaRegCircleCheck } from "react-icons/fa6";
import { MdDragIndicator } from "react-icons/md";
import { DEFAULT_TYPE_COLOR, getReadableTextColor, toIdSet } from "./TypeChips";

const LANES = [
  {
    status: "in_progress",
    title: "In-Progress",
    dot: "bg-blue-500",
    empty: "Nothing in progress",
  },
  {
    status: "completed",
    title: "Completed",
    dot: "bg-green-500",
    empty: "Nothing completed yet",
  },
];

// One type: a pill to drag, and a button that does the same move with a click.
function TypeCard({ type, status, canMove, onMove }) {
  const { ref, isDragging } = useDraggable({
    // The name, so what a screen reader hears while dragging makes sense.
    // The id the server needs travels in `data`.
    id: type.name,
    data: { typeId: type._id, status },
    disabled: !canMove,
  });

  const color = type.color || DEFAULT_TYPE_COLOR;
  const isCompleted = status === "completed";

  return (
    <li className="flex items-center gap-2 m-0">
      <div
        ref={ref}
        className={`flex-1 min-w-0 flex items-center gap-1 rounded-md border bg-white px-1.5 py-1.5 ${
          canMove ? "cursor-grab active:cursor-grabbing" : ""
        } ${
          isDragging
            ? "border-orange-300 shadow-lg"
            : "border-gray-200 shadow-sm"
        }`}
      >
        {canMove && (
          <MdDragIndicator
            className="h-4 w-4 shrink-0 text-gray-400"
            aria-hidden="true"
          />
        )}
        <span
          className="truncate rounded-md px-2 py-[2px] text-[12px] font-medium leading-5"
          style={{ background: color, color: getReadableTextColor(color) }}
        >
          {type.name}
        </span>
      </div>

      {canMove && (
        <button
          type="button"
          title={
            isCompleted ? "Move back to In-Progress" : "Mark as completed"
          }
          aria-label={
            isCompleted
              ? `Move ${type.name} back to In-Progress`
              : `Mark ${type.name} as completed`
          }
          onClick={() =>
            onMove(type._id, isCompleted ? "in_progress" : "completed")
          }
          // Hidden while its pill is away, so the row does not show a lone button
          className={`shrink-0 flex items-center justify-center h-[2rem] w-[2rem] rounded-md border border-gray-200 bg-white hover:bg-gray-50 ${
            isDragging ? "invisible" : ""
          }`}
        >
          {isCompleted ? (
            <FaUndo className="h-3.5 w-3.5 text-gray-500" />
          ) : (
            <FaRegCircleCheck className="h-4 w-4 text-green-600" />
          )}
        </button>
      )}
    </li>
  );
}

function TypeLane({ lane, types, canMove, onMove }) {
  const { ref, isDropTarget } = useDroppable({
    id: lane.title,
    data: { status: lane.status },
    // Only types from the other list can be dropped here.
    accept: (source) => source?.data?.status !== lane.status,
  });

  return (
    <div
      ref={ref}
      className={`rounded-md border border-dashed p-2 min-h-[5.5rem] transition-colors ${
        isDropTarget
          ? "border-orange-400 bg-orange-50"
          : "border-gray-300 bg-gray-50"
      }`}
    >
      <h4 className="flex items-center gap-2 mb-2 text-[13px] font-medium text-gray-700">
        <span className={`w-[7px] h-[7px] rounded-full ${lane.dot}`} />
        {lane.title}
        <span className="font-normal text-gray-400">{types.length}</span>
      </h4>

      {types.length > 0 ? (
        <ul className="flex flex-col gap-1.5 list-none p-0 m-0">
          {types.map((type) => (
            <TypeCard
              key={type._id}
              type={type}
              status={lane.status}
              canMove={canMove}
              onMove={onMove}
            />
          ))}
        </ul>
      ) : (
        <p className="py-2 text-[13px] text-gray-400">{lane.empty}</p>
      )}
    </div>
  );
}

// The types of one subscription in two lists, In-Progress and Completed.
// A type moves to the other list by dragging it there or with its button;
// `onMove(typeId, status)` is called either way.
export default function TypeBoard({
  types,
  completedIds,
  canComplete = false,
  canReopen = false,
  onMove,
  // Told true while a type is being dragged, false when the drag is over.
  onDraggingChange,
}) {
  const list = (types || []).filter((type) => type && type._id && type.name);
  const completed = toIdSet(completedIds);

  const byStatus = {
    in_progress: list.filter((type) => !completed.has(String(type._id))),
    completed: list.filter((type) => completed.has(String(type._id))),
  };

  const reportDragging = (isDragging) => {
    if (typeof onDraggingChange === "function") onDraggingChange(isDragging);
  };

  const handleDragEnd = (event) => {
    reportDragging(false);
    if (event.canceled) return;

    const { source, target } = event.operation;
    const typeId = source?.data?.typeId;
    const status = target?.data?.status;

    if (!typeId || !status || source.data.status === status) return;
    onMove(typeId, status);
  };

  if (list.length === 0) {
    return (
      <p className="px-3 py-3 text-sm text-gray-400">
        No types selected. Use Edit to choose what this subscription covers.
      </p>
    );
  }

  return (
    <DragDropProvider
      onDragStart={() => reportDragging(true)}
      onDragEnd={handleDragEnd}
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3">
        {LANES.map((lane) => (
          <TypeLane
            key={lane.status}
            lane={lane}
            types={byStatus[lane.status]}
            // Leaving In-Progress completes a type; leaving Completed reopens it.
            canMove={lane.status === "in_progress" ? canComplete : canReopen}
            onMove={onMove}
          />
        ))}
      </div>
      {(canComplete || canReopen) && (
        <p className="px-3 pb-3 -mt-1 text-[12px] text-gray-400">
          Drag a type to the other list, or use its button.
        </p>
      )}
    </DragDropProvider>
  );
}
