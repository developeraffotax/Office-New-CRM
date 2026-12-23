import React from "react";

// The company's page on Companies House, found by its registration number.
// The same link as the Company Name column on the Jobs page.
const getCompanyUrl = (regNumber) => {
  const number = String(regNumber ?? "").trim();

  return number
    ? `https://find-and-update.company-information.service.gov.uk/company/${encodeURIComponent(
        number
      )}`
    : "";
};

export const createCompanyNameColumn = () => ({
  accessorKey: "companyName",
  minSize: 190,
  maxSize: 300,
  size: 200,
  grow: false,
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
          Company Name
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
    const companyName = cell.getValue();
    const companyUrl = getCompanyUrl(row.original?.regNumber);

    return (
      <div className="w-full h-full flex items-center justify-start">
        {companyUrl ? (
          <a
            href={companyUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="Open on Companies House"
            onClick={(e) => e.stopPropagation()}
            className="text-[#0078c8] hover:text-[#0053c8] hover:underline"
          >
            {companyName}
          </a>
        ) : (
          // No registration number, so there is no page to open.
          <span>{companyName}</span>
        )}
      </div>
    );
  },
  filterFn: (row, columnId, filterValue) => {
    const cellValue = row.original[columnId]?.toString().toLowerCase() || "";
    return cellValue.includes(filterValue.toLowerCase());
  },
});

export default createCompanyNameColumn;


