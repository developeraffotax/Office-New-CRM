export const ownerColumn = ({users, ownerOptions, handleUpdateLead}) => {

    // Names the admin allowed as Owner. Every job user while no list is set.
    const options = ownerOptions || users || [];

    // A value that is not on the list (set before the list existed) still has to show
    const isExtra = (value) =>
      Boolean(value) && value !== "empty" && !options.includes(value);

    return         {
          id: "Owner",
          // accessorKey: "job.lead",
          accessorFn: (row) => row.job?.lead || "",
                      header: "Owner",
          Header: ({ column }) => {
            const filterValue = column.getFilterValue() || "";

            return (
              <div className=" flex flex-col gap-[2px]">
                <span
                  className="  cursor-pointer"
                  title="Clear Filter"
                  onClick={() => {
                    column.setFilterValue("");
                  }}
                >
                  {/* CL.Owner */}
                  Owner
                </span>
                <select
                  value={filterValue}
                  onChange={(e) => column.setFilterValue(e.target.value)}
                  className="font-normal h-[1.8rem] w-full cursor-pointer bg-gray-50 rounded-md border border-gray-200 outline-none"
                >
                  <option value="">Select</option>
                  {isExtra(filterValue) && (
                    <option value={filterValue}>{filterValue}</option>
                  )}
                  {options.map((lead, i) => (
                    <option key={i} value={lead}>
                      {lead}
                    </option>
                  ))}
                  <option value="empty">Empty</option>
                </select>
              </div>
            );
          },
          Cell: ({ cell, row }) => {
            const leadValue = cell.getValue();

            return (
              <div className="w-full">
                <select
                  value={leadValue || ""}
                  onChange={(e) =>
                    handleUpdateLead(row.original._id, e.target.value)
                  }
                  className="w-full h-[2rem] rounded-md border-none bg-transparent outline-none"
                >
                  <option value="empty"></option>
                  {isExtra(leadValue) && (
                    <option value={leadValue}>{leadValue}</option>
                  )}
                  {options.map((lead, i) => (
                    <option value={lead} key={i}>
                      {lead}
                    </option>
                  ))}
                </select>
              </div>
            );
          },


          // filterFn: "equals",
          filterSelectOptions: options.map((lead) => lead),
          filterVariant: "select",
          size: 100,
          minSize: 70,
          maxSize: 140,
          grow: false,
        }
}
