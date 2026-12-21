import { format } from "date-fns";
import DateRangePopover from "../../../../utlis/DateRangePopover";
import { useEffect, useMemo, useRef, useState, memo } from "react";
import toast from "react-hot-toast";
import { differenceInCalendarDays, startOfDay } from "date-fns";



const START_DATE_FILTERS = [
  "Expired",
  "Yesterday",
  "Today",
  "Tomorrow",
  "2 days later",
  "3 days later",
  "In 7 days",
  "In 15 days",
  "In 30 Days",
  "In 60 Days",
  "Upcoming",
];

export const deadlineColumn = (ctx) => ({
  accessorKey: "deadline",
  header: "Deadline",

  Header: ({ column }) => (
    <StartDateHeader column={column} filter={column.getFilterValue()} />
  ),

  Cell: (props) => <StartDateCell {...props} ctx={ctx} />,

  size: 100,
  minSize: 90,
  maxSize: 110,
  grow: false,
});

/* ---------------- HEADER ---------------- */

const StartDateHeader = memo(({ column, filter }) => {
  const [filterValue, setFilterValue] = useState("");
  const [showPopover, setShowPopover] = useState(false);

  const selectRef = useRef(null);
  const rangeRef = useRef({ from: "", to: "" });

  // ✅ Mirror the applied filter in the dropdown, whether it was set here
  // or from outside the table (outside filter buttons, default filter)
  useEffect(() => {
    if (filter?.type === "preset") {
      setFilterValue(filter.value);
      setShowPopover(false);
      rangeRef.current = { from: "", to: "" };
    } else if (filter?.type === "range") {
      setFilterValue("Custom Range");
      rangeRef.current = { from: filter.from, to: filter.to };
    } else {
      setFilterValue("");
      setShowPopover(false);
      rangeRef.current = { from: "", to: "" };
    }
  }, [filter]);

  // ✅ Push filter to MRT (server-side format)
  const handleChange = (e) => {
    const val = e.target.value;
    setFilterValue(val);

    if (val === "Custom Range") {
      setShowPopover(true);
      return;
    }

    setShowPopover(false);
    column.setFilterValue(val ? { type: "preset", value: val } : undefined);
  };

  const handleRangeChange = (key, val) => {
    rangeRef.current = { ...rangeRef.current, [key]: val };

    const { from, to } = rangeRef.current;

    if (from && to) {
      column.setFilterValue({ type: "range", from, to });
    }
  };

  return (
    <div className="flex flex-col gap-[2px] relative">
      <span
        className="ml-1 cursor-pointer"
        title="Clear Filter"
        onClick={() => {
          setFilterValue("");
          setShowPopover(false);
          rangeRef.current = { from: "", to: "" };
          column.setFilterValue(undefined);
        }}
      >
        Deadline
      </span>

      <select
        ref={selectRef}
        value={filterValue}
        onChange={handleChange}
        className="h-[1.8rem] w-full rounded-md border border-gray-200 font-normal outline-none"
      >
        <option value="">Select</option>

        {START_DATE_FILTERS.map((opt) => (
          <option key={opt} value={opt}>
            {opt}
          </option>
        ))}

        <option value="Custom Range">Custom Date</option>
      </select>

      {showPopover && (
        <DateRangePopover
          anchorRef={selectRef}
          onChange={handleRangeChange}
          onClose={() => setShowPopover(false)}
        />
      )}
    </div>
  );
});

/* ---------------- CELL ---------------- */

const StartDateCell = memo(({ cell, row, ctx }) => {
  const initialDate = useMemo(() => {
    const d = new Date(cell.getValue());
    return isNaN(d) ? "" : d.toISOString().split("T")[0];
  }, [cell]);

  const [date, setDate] = useState(initialDate);
  const [editing, setEditing] = useState(false);

  const commitChange = (value) => {
    const parsed = new Date(value);

    if (isNaN(parsed)) {
      toast.error("Please enter a valid date");
      return;
    }

    setDate(value);

    ctx.updateAlocateTask(row.original._id, "", "", value);

    setEditing(false);
  };

  return (
    <div className="w-full">
      {!editing ? (
        <p className="cursor-pointer" onDoubleClick={() => setEditing(true)}>
          {date ? format(new Date(date), "dd-MMM-yyyy") : "-"}
        </p>
      ) : (
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          onBlur={(e) => commitChange(e.target.value)}
          className="h-[2rem] w-full text-center rounded-md border outline-none"
        />
      )}
    </div>
  );
});



 















export const deadlineInColumn = () => ({
  id: "deadlineIn",

  header: "Deadline In",

  accessorFn: (row) => {
    if (!row.deadline) return null;

    const deadline = startOfDay(new Date(row.deadline));
    const today = startOfDay(new Date());

    return differenceInCalendarDays(deadline, today);
  },

  Cell: ({ cell }) => {
    const days = cell.getValue();

    if (days === null) {
      return <span className="text-gray-400">-</span>;
    }

    return (
      <span
        className={`px-2 py-1 rounded-full text-xs font-medium whitespace-nowrap ${
          days > 0
            ? "bg-green-100 text-green-700"
            : days === 0
            ? "bg-orange-100 text-orange-700"
            : "bg-red-100 text-red-700"
        }`}
      >
        {days > 0
          ? `${days}d left`
          : days === 0
          ? "Today"
          : `${Math.abs(days)}d overdue`}
      </span>
    );
  },

  size: 110,
  minSize: 100,
  maxSize: 130,
  grow: false,
});