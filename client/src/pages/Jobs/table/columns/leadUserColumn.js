import { isAdmin } from "../../../../utlis/checkPermission";

export const leadUserColumn = ({ users, leadOptions, handleUpdateLeadUser, auth }) => {
  const is_admin = isAdmin(auth?.user);

  // Names the admin allowed as Lead. Every job user while no list is set.
  const options = leadOptions || users || [];

  // A value that is not on the list (set before the list existed) still has to show
  const isExtra = (value) =>
    Boolean(value) && value !== "empty" && !options.includes(value);

  return {
    id: "Lead",


    accessorFn: (row) => row.job?.leadUser || "",

            header: "Lead",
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
            {/* Job.Owner */}
            Lead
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
            {options.map((username, i) => (
              <option key={i} value={username}>
                {username}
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
          {is_admin ? (
            <select
              value={leadValue || ""}
              onChange={(e) =>
                handleUpdateLeadUser(row.original._id, e.target.value)
              }
              className="w-full h-[2rem] rounded-md border-none bg-transparent outline-none"
            >
              <option value="empty"></option>
              {isExtra(leadValue) && (
                <option value={leadValue}>{leadValue}</option>
              )}
              {options.map((username, i) => (
                <option value={username} key={i}>
                  {username}
                </option>
              ))}
            </select>
          ) : (
            <span className="w-full  ">{leadValue || ""}</span>
          )}
        </div>
      );
    },

    // filterFn: "equals",
    filterSelectOptions: options.map((username) => username),
    filterVariant: "select",
    size: 100,
    minSize: 70,
    maxSize: 140,
    grow: false,
  };
};
