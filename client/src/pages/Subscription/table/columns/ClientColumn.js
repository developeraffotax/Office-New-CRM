import React from "react";

// `openDetails` is optional: screens that do not pass it show the name as
// plain text.
export const createClientColumn = ({ openDetails } = {}) => ({
  accessorKey: "clientName",
  header: "Client",
  Header: ({ column }) => {
    return (
      <div className=" flex flex-col gap-[2px]">
        <span
          className="ml-1 cursor-pointer"
          title="Clear Filter"
          onClick={() => {
            column.setFilterValue("");
          }}
        >
          Client
        </span>
        <input
          type="search"
          value={column.getFilterValue() || ""}
          onChange={(e) => column.setFilterValue(e.target.value)}
          className="font-normal h-[1.8rem] px-2 cursor-pointer bg-gray-50 rounded-md border border-gray-200 outline-none"
        />
      </div>
    );
  },
  Cell: ({ cell, row }) => {
    const clientName = cell.getValue();

    if (typeof openDetails !== "function") return <>{clientName}</>;

    return (
      <button
        type="button"
        title="Open subscription details"
        onClick={() => openDetails(row.original)}
        className="max-w-full truncate text-left cursor-pointer text-[#0078c8] hover:text-[#0053c8] hover:underline"
      >
        {clientName}
      </button>
    );
  },
  filterFn: (row, columnId, filterValue) => {
    const cellValue = row.original[columnId]?.toString().toLowerCase() || "";
    return cellValue.includes(filterValue.toLowerCase());
  },
  size: 120,
  minSize: 80,
  maxSize: 150,
  grow: false,
});

export default createClientColumn;
