import React from "react";
import TypeChips from "../../TypeChips";

const typeId = (type) => (type && typeof type === "object" ? type._id : type);

// Types found on the rows themselves, for screens that do not pass the full
// list of types.
const typesInUse = (table) => {
  const found = new Map();

  table.getPreFilteredRowModel().rows.forEach((row) => {
    (row.original.subscriptionTypes || []).forEach((type) => {
      if (type?._id && type?.name) found.set(type._id, type);
    });
  });

  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name));
};

// What the subscription covers (Bookkeeping, Accounts, ...). A subscription
// can have several.
export const createTypesColumn = ({ subscriptionTypes } = {}) => ({
  id: "subscriptionTypes",
  header: "Types",
  // Names as text, so the table search finds them.
  accessorFn: (row) =>
    (row.subscriptionTypes || [])
      .map((type) => type?.name)
      .filter(Boolean)
      .join(", "),
  Header: ({ column, table }) => {
    const options = subscriptionTypes?.length
      ? subscriptionTypes
      : typesInUse(table);

    return (
      <div className=" flex flex-col gap-[2px]">
        <span
          className="ml-1 cursor-pointer"
          title="Clear Filter"
          onClick={() => {
            column.setFilterValue("");
          }}
        >
          Types
        </span>
        <select
          value={column.getFilterValue() || ""}
          onChange={(e) => column.setFilterValue(e.target.value)}
          className="font-normal h-[1.8rem] cursor-pointer bg-gray-50 rounded-md border border-gray-200 outline-none"
        >
          <option value="">Select</option>
          {options.map((type) => (
            <option key={type._id} value={type._id}>
              {type.name}
            </option>
          ))}
        </select>
      </div>
    );
  },
  // Completed types carry a tick.
  Cell: ({ row }) => (
    <TypeChips
      types={row.original.subscriptionTypes}
      completedIds={row.original.completedTypes}
    />
  ),
  // The filter value is a type id.
  filterFn: (row, columnId, filterValue) => {
    if (!filterValue) return true;

    return (row.original.subscriptionTypes || []).some(
      (type) => typeId(type) === filterValue
    );
  },
  size: 200,
  minSize: 100,
  maxSize: 280,
  grow: false,
});

export default createTypesColumn;
