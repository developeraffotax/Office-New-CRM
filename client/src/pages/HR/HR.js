import React, { useEffect, useMemo, useRef, useState } from "react";

import { IoBriefcaseOutline, IoClose } from "react-icons/io5";
import { style } from "../../utlis/CommonStyle";
import axios from "axios";

import HandleHRModal from "../../components/hr/HandleHRModal";
import HandleDepartmentModal from "../../components/hr/HandleDepartmentModal";
import { AiTwotoneDelete } from "react-icons/ai";
import {
  MdOutlineEdit,
  MdOutlineModeEdit,
  MdOutlineSaveAlt,
} from "react-icons/md";
import { IoIosArrowDown, IoIosArrowUp } from "react-icons/io";
import Swal from "sweetalert2";
import toast from "react-hot-toast";
import {
  MaterialReactTable,
  useMaterialReactTable,
} from "material-react-table";
import Loader from "../../utlis/Loader";
import { RiEdit2Line } from "react-icons/ri";
import { GoEye, GoEyeClosed } from "react-icons/go";
import { GrCopy } from "react-icons/gr";
import { TbLoader, TbLoader2 } from "react-icons/tb";
import { LuLink } from "react-icons/lu";

import HandleHrRoleModal from "../../components/hr/HandleHrRoleModal";
import QuickAccess from "../../utlis/QuickAccess";
import { useSelector } from "react-redux";

import OverviewForPages from "../../utlis/overview/OverviewForPages";
import { Link } from "react-router-dom";
import { FiExternalLink } from "react-icons/fi";
import { formatRef, refFilterFn } from "../../utlis/formatRef";
import {
  Button,
  Checkbox,
  FormControlLabel,
  MenuItem,
  Popover,
  Select,
} from "@mui/material";
import HandleHrProductModal from "../../components/hr/HandleHrProductModal";
import { FaGoogleDrive } from "react-icons/fa";
import {
  hasPermission,
  hasSubrole,
  isAdmin,
} from "../../utlis/checkPermission";
import { DragDropProvider } from "@dnd-kit/react";
import { useSortable } from "@dnd-kit/react/sortable";
import { move } from "@dnd-kit/helpers";

const months = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const availableSorts = [
  { label: "Position", value: "position" },
  { label: "Created Date", value: "createdAt" },
  { label: "Category", value: "category" },
  { label: "Title", value: "title" },
  { label: "Software", value: "software" },
];

const updates_object_init = {
  title: "",
  department: "",
  category: "",
  software: "",
};

const initialColumnVisibility = {
  move: true,
  selection: true,
  numbering: true,

  hrTaskRef: true,
  role: true,
  department: true,
  product: true,
  software: true,
};

// ---------- Sortable User Chip ----------
function SortableUser({ id, index, children, className, onClick }) {
  const { ref, isDragging } = useSortable({
    id,
    index,
    type: "user",
    accept: "user",
  });

  return (
    <div
      ref={ref}
      className={className}
      style={{
        opacity: isDragging ? 0.55 : 1,
        cursor: "grab",
        zIndex: isDragging ? 50 : undefined,
      }}
      onClick={onClick}
    >
      {children}
    </div>
  );
}

// ---------- Sortable Department Chip ----------
function SortableDepartment({ id, index, children, className, onClick }) {
  const { ref, isDragging } = useSortable({
    id,
    index,
    type: "department",
    accept: "department",
  });

  return (
    <div
      ref={ref}
      className={className}
      style={{
        opacity: isDragging ? 0.55 : 1,
        cursor: "grab",
        zIndex: isDragging ? 50 : undefined,
      }}
      onClick={onClick}
    >
      {children}
    </div>
  );
}

export default function HR() {
  const auth = useSelector((state) => state.auth.auth);

  const [showAddTask, setShowAddTask] = useState(false);
  const [taskId, setTaskId] = useState("");
  const [users, setUsers] = useState([]);
  const [userName, setUserName] = useState([]);
  const [taskData, setTaskData] = useState([]);
  const initialLoad = useRef(true);
  const [isloading, setIsLoading] = useState(false);
  const [deparmentsData, setDepartmentData] = useState([]);
  const [hrRoleData, setHrRoleData] = useState([]);
  const [hrProductData, setHrProductData] = useState([]);
  const [ishandleDepartment, setIshandleDepartment] = useState(false);
  const [isHandleHrRole, setIsHandleHrRole] = useState(false);
  const [isHandleHrProduct, setIsHandleHrProduct] = useState(false);
  const [departmentId, setDepartmentId] = useState("");
  const [hrRole, setHrRole] = useState(null);
  const [hrProduct, setHrProduct] = useState(null);
  const closeProject = useRef(null);
  const [showDepartment, setShowDepartment] = useState(false);
  const [showHrRoles, setShowHrRoles] = useState(false);
  const [showHrProducts, setShowHrProducts] = useState(false);
  const [copyDescription, setCopyDescription] = useState("");
  const [showDescription, setShowDescription] = useState(false);

  const [showManageMenu, setShowManageMenu] = useState(false);

  const [showcolumn, setShowColumn] = useState(false);
  const [columnVisibility, setColumnVisibility] = useState({
    ...initialColumnVisibility,
  });

  const [enableRowOrdering, setEnableRowOrdering] = useState(true);

  const [departmentFilter, setDepartmentFilter] = useState("");
  const [productFilter, setProductFilter] = useState("");   // ← add this


  const shouldShowProductFilter =  useMemo(() => {

    return departmentFilter && hrProductData?.length > 0
  }, [departmentFilter, hrProductData]);
    
  const [copyLoad, setCopyLoad] = useState(false);
  const currentMonthIndex = new Date().getMonth();
  const [month, setMonth] = useState(currentMonthIndex);

  const [open, setOpen] = useState(false);

  const [sortFields, setSortFields] = useState([
    // Example:
    { field: "position", direction: "asc" },
  ]);

 

  const handleFieldToggle = (field) => {
    setSortFields((prev) => {
      const exists = prev.find((x) => x.field === field);

      if (exists) {
        return prev.filter((x) => x.field !== field);
      }

      return [
        ...prev,
        {
          field,
          direction: "asc",
        },
      ];
    });
  };

  const handleDirectionChange = (field, direction) => {
    setSortFields((prev) =>
      prev.map((item) =>
        item.field === field ? { ...item, direction } : item,
      ),
    );
  };

  const buildSortQuery = () => {
    return sortFields
      .map((item) => `${item.field}:${item.direction}`)
      .join(",");
  };

  // const [activeBtn, setActiveBtn] = useState("");
  const [showJobHolder, setShowJobHolder] = useState(true);
  const [active1, setActive1] = useState("");

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setShowDescription(false);
      }
    };

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

useEffect(() => {
  if (!userName?.length) return;

  const saved =
    JSON.parse(localStorage.getItem("visibileHrColumn")) || {};

  const defaults = {
    ...initialColumnVisibility,
    ...Object.fromEntries(userName.map((name) => [name, true])),
  };

  // Keys come from the current users, values from the saved preference
  setColumnVisibility(
    Object.fromEntries(
      Object.entries(defaults).map(([key, visible]) => [
        key,
        saved[key] ?? visible,
      ]),
    ),
  );
}, [userName]);

  const toggleColumnVisibility = (column) => {
    const updatedVisibility = {
      ...columnVisibility,
      [column]: !columnVisibility[column],
    };
    setColumnVisibility(updatedVisibility);
    localStorage.setItem("visibileHrColumn", JSON.stringify(updatedVisibility));
  };

  // --------------Get All Tasks---------->
  const getAllTasks = async () => {
    if (initialLoad.current) {
      setIsLoading(true);
    }
    try {
      const sort = buildSortQuery();

      const { data } = await axios.get(
        `${process.env.REACT_APP_API_URL}/api/v1/hr/all/tasks?sort=${sort}`,
      );

      const rawTasks = data?.tasks;

      if (auth?.user?.role?.name === "Admin") {
        setTaskData(rawTasks);
      } else {
        const filteredTasks = rawTasks?.filter((task) =>
          task?.department?.users?.some(
            (u) => u?.user?.name === auth?.user?.name,
          ),
        );

        setTaskData(filteredTasks);
      }
    } catch (error) {
      console.log(error);
    } finally {
      if (initialLoad) {
        setIsLoading(false);
        initialLoad.current = false;
      }
    }
  };

  useEffect(() => {
    getAllTasks();
    // eslint-disable-next-line
  }, []);

  // ----------Fetch All Departments-------->
  const fetchAllDepartments = async () => {
    try {
      const { data } = await axios.get(
        `${process.env.REACT_APP_API_URL}/api/v1/department/all`,
      );

      let departments = data.departments;

      if (!isAdmin(auth?.user)) {
        departments = departments.filter((dpt) =>
          dpt.users.some((user) => user?.user._id === auth?.user?.id),
        );
      }

      // Apply saved order
      const savedOrder = JSON.parse(
        localStorage.getItem("hr_departmentsOrder") || "null",
      );
      if (savedOrder) {
        departments = mergeDepartmentsWithSavedOrder(departments, savedOrder);
      }

      console.log("🧡🧡🧡🧡🧡🧡 Departments:", departments);
      setDepartmentData(departments);
    } catch (error) {
      console.log(error);
    }
  };

  useEffect(() => {
    fetchAllDepartments();
    // eslint-disable-next-line
  }, []);

  // ----------Fetch All Roles-------->
  const fetchAllHrRoles = async () => {
    try {
      const { data } = await axios.get(
        `${process.env.REACT_APP_API_URL}/api/v1/hrRole/all`,
      );
      setHrRoleData(data.hrRoles);
    } catch (error) {
      console.log(error);
    }
  };

  const fetchAllHrProducts = async () => {
    try {
      const { data } = await axios.get(
        `${process.env.REACT_APP_API_URL}/api/v1/hrProduct/all`,
      );
      const savedOrder = JSON.parse(
        localStorage.getItem("hr_productsOrder") || "null",
      );
      // Works for any list with _id, so it's reused for products
      setHrProductData(
        mergeDepartmentsWithSavedOrder(data.products, savedOrder),
      );
    } catch (error) {
      console.log(error);
    }
  };

  useEffect(() => {
    fetchAllHrRoles();
    fetchAllHrProducts();
  }, []);

  function mergeWithSavedOrder(fetchedUsernames, savedOrder) {
    const savedSet = new Set(savedOrder);

    // Preserve the order from savedOrder, but only if the username still exists in the fetched data
    const ordered = savedOrder.filter((name) =>
      fetchedUsernames.includes(name),
    );

    // Add any new usernames that aren't in the saved order
    const newOnes = fetchedUsernames.filter((name) => !savedSet.has(name));

    return [...ordered, ...newOnes];
  }

  function mergeDepartmentsWithSavedOrder(fetchedDepartments, savedOrder) {
    if (!savedOrder || !Array.isArray(savedOrder)) return fetchedDepartments;

    const savedSet = new Set(savedOrder);
    const deptMap = new Map(fetchedDepartments.map((d) => [d._id, d]));

    // Keep saved order (only departments that still exist)
    const ordered = savedOrder.map((id) => deptMap.get(id)).filter(Boolean);

    // Append any new departments that aren't in the saved order
    const newOnes = fetchedDepartments.filter((d) => !savedSet.has(d._id));

    return [...ordered, ...newOnes];
  }

  //---------- Get All Users-----------
  const getAllUsers = async () => {
    let URL = `${process.env.REACT_APP_API_URL}/api/v1/user/get/active/team`;

    if (isAdmin(auth?.user)) {
      URL = `${process.env.REACT_APP_API_URL}/api/v1/user/get_all/users`;
    }

    try {
      const { data } = await axios.get(URL);

      setUsers(
        data?.users?.filter((user) =>
          user.role?.access.some((item) => item?.permission?.includes("HR")),
        ) || [],
      );

      const userNameArr = data?.users
        ?.filter((user) =>
          user.role?.access.some((item) => item?.permission?.includes("HR")),
        )
        .map((user) => user.name);

      setUserName(userNameArr);

      const savedOrder = JSON.parse(localStorage.getItem("hr_usernamesOrder"));
      if (savedOrder) {
        const savedUserNames = mergeWithSavedOrder(userNameArr, savedOrder);

        setUserName(savedUserNames);
      }
    } catch (error) {
      console.log(error);
    }
  };

  useEffect(() => {
    getAllUsers();
    // eslint-disable-next-line
  }, []);

  // -----------Copy Task-------->
  const handleCopyTask = async (id) => {
    setCopyLoad(true);
    try {
      const { data } = await axios.post(
        `${process.env.REACT_APP_API_URL}/api/v1/hr/copy/task/${id}`,
      );
      if (data) {
        getAllTasks();
        toast.success("Task copied successfully!");
      }
    } catch (error) {
      console.log(error);
      toast.error(error?.response?.data?.message);
    } finally {
      setCopyLoad(false);
    }
  };

  // ------Close Departments------------
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        closeProject.current &&
        !closeProject.current.contains(event.target)
      ) {
        setShowDepartment(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // ---------Delete Departments-------->
  const handleDeleteConfirmation = (did) => {
    Swal.fire({
      title: "Are you sure?",
      text: "You won't be able to revert this!",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#3085d6",
      cancelButtonColor: "#d33",
      confirmButtonText: "Yes, delete it!",
    }).then((result) => {
      if (result.isConfirmed) {
        deleteDepartment(did);
        Swal.fire("Deleted!", "Your deprtment has been deleted.", "success");
      }
    });
  };
  const deleteDepartment = async (id) => {
    try {
      const { data } = await axios.delete(
        `${process.env.REACT_APP_API_URL}/api/v1/department/delete/${id}`,
      );
      if (data) {
        fetchAllDepartments();
        fetchAllHrProducts();
      }
    } catch (error) {
      console.log(error);
      toast.error(error?.response?.data?.message);
    }
  };

  // ---------Delete Role-------->
  const handleDeleteRoleConfirmation = (id) => {
    Swal.fire({
      title: "Are you sure?",
      text: "You won't be able to revert this!",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#3085d6",
      cancelButtonColor: "#d33",
      confirmButtonText: "Yes, delete it!",
    }).then((result) => {
      if (result.isConfirmed) {
        deleteRole(id);
        Swal.fire("Deleted!", "Your role has been deleted.", "success");
      }
    });
  };
  const deleteRole = async (id) => {
    try {
      const { data } = await axios.delete(
        `${process.env.REACT_APP_API_URL}/api/v1/hrRole/delete/${id}`,
      );
      if (data) {
        fetchAllHrRoles();
      }
    } catch (error) {
      console.log(error);
      toast.error(error?.response?.data?.message);
    }
  };

  // ---------Delete Role-------->
  const handleDeleteProductConfirmation = (id) => {
    Swal.fire({
      title: "Are you sure?",
      text: "You won't be able to revert this!",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#3085d6",
      cancelButtonColor: "#d33",
      confirmButtonText: "Yes, delete it!",
    }).then((result) => {
      if (result.isConfirmed) {
        deleteProduct(id);
        Swal.fire("Deleted!", "Your product has been deleted.", "success");
      }
    });
  };
  const deleteProduct = async (id) => {
    try {
      const { data } = await axios.delete(
        `${process.env.REACT_APP_API_URL}/api/v1/hrProduct/delete/${id}`,
      );
      if (data) {
        fetchAllHrProducts();
      }
    } catch (error) {
      console.log(error);
      toast.error(error?.response?.data?.message);
    }
  };

  // ---------Delete Task-------->
  const handleDeleteTaskConfirmation = (tid) => {
    Swal.fire({
      title: "Are you sure?",
      text: "You won't be able to revert this!",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#3085d6",
      cancelButtonColor: "#d33",
      confirmButtonText: "Yes, delete it!",
    }).then((result) => {
      if (result.isConfirmed) {
        deleteTask(tid);
        Swal.fire("Deleted!", "Your Task has been deleted.", "success");
      }
    });
  };
  const deleteTask = async (id) => {
    try {
      const { data } = await axios.delete(
        `${process.env.REACT_APP_API_URL}/api/v1/hr/remove/task/${id}`,
      );
      if (data) {
        setTaskData((prevTasks) => prevTasks.filter((task) => task._id !== id));
        getAllTasks();
      }
    } catch (error) {
      console.log(error);
      toast.error(error?.response?.data?.message);
    }
  };

  // Update User Status
  const updateUserStatus = async (taskId, statusId, newStatus) => {
    try {
      const { data, status } = await axios.put(
        `${process.env.REACT_APP_API_URL}/api/v1/hr/update/status/${taskId}`,
        { statusId, status: newStatus },
      );
      if (data) {
        getAllTasks();
      }
      return status;
    } catch (error) {
      console.log(error);
      toast.error(error?.response?.data?.message);
    }
  };

  // BULK EDITING
  const [rowSelection, setRowSelection] = useState({});

  const [showEdit, setShowEdit] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);

  const [updates, setUpdates] = useState(updates_object_init);

  const handle_on_change_update = (e) => {
    setUpdates((prev) => {
      return {
        ...prev,
        [e.target.name]: e.target.value,
      };
    });
  };

  // -------Update Bulk ROWS------------->

  const updateBulkRows = async (e) => {
    e.preventDefault();
    setIsUpdating(true);

    try {
      const { data } = await axios.put(
        `${process.env.REACT_APP_API_URL}/api/v1/hr/update/bulk`,
        {
          rowSelection: Object.keys(rowSelection).filter(
            (id) => rowSelection[id] === true,
          ),
          updates,
        },
      );

      if (data) {
        setUpdates(updates_object_init);
        toast.success("Rows Updated💚💚");
        getAllTasks();
      }
    } catch (error) {
      console.log(error?.response?.data?.message);
      toast.error("Something went wrong!");
    } finally {
      setIsUpdating(false);
    }
  };

  const [isFetching, setIsFetching] = useState(false);
  const getSingleTask = async (id) => {
    setIsFetching(true);
    try {
      const { data, status } = await axios.get(
        `${process.env.REACT_APP_API_URL}/api/v1/hr/task/detail/${id}`,
      );

      if (data) {
        setCopyDescription(data.task?.description || "");
      }
    } catch (error) {
      console.log(error?.response?.data?.message);
      toast.error("Something went wrong!");
    } finally {
      setIsFetching(false);
    }
  };

  // ---------------Table Detail------------->
  const columns = useMemo(
    () => [
      {
        id: "hrTaskRef",
        accessorFn: (row) => row.hrTaskRef || "", // safely handle missing jobRef
        // header: "Ref",
        size: 70,

        Header: ({ column }) => {
          return (
            <div className="flex flex-col gap-1">
              <span className="font-semibold">Ref</span>

              {/* 🔍 Header Search Input */}
              <input
                type="text"
                className="border font-normal rounded px-2 py-1 text-sm outline-none"
                value={column.getFilterValue() ?? ""}
                onChange={(e) => column.setFilterValue(e.target.value)}
              />
            </div>
          );
        },
        filterFn: refFilterFn,

        Cell: ({ cell }) => {
          const prefix = "HR";
          const number = cell.getValue();
          const cellValue = formatRef(prefix, number);

          const handleCopy = () => {
            if (!number) return;
            navigator.clipboard.writeText(cellValue);
            toast.success(`Copied ${cellValue}`);
          };

          return (
            <span
              className=" text-gray-700 font-semibold text-sm cursor-pointer "
              onClick={handleCopy}
              title="Click to copy"
            >
              {cellValue}
            </span>
          );
        },
      },

      {
        accessorKey: "hrRole.roleName",
        id: "role",
        minSize: 100,
        maxSize: 200,
        size: 150,
        grow: false,
        Header: ({ column }) => {
          return (
            <div className="flex flex-col gap-[2px]">
              <span
                className="ml-1 cursor-pointer"
                title="Clear Filter"
                onClick={() => column.setFilterValue("")}
              >
                Role
              </span>
              <select
                value={column.getFilterValue() || ""}
                onChange={(e) => column.setFilterValue(e.target.value)}
                className="font-normal h-[1.8rem] cursor-pointer bg-gray-50 rounded-md border border-gray-200 outline-none"
              >
                <option value="">Select</option>
                {hrRoleData?.map((role) => (
                  <option key={role?._id} value={role?.roleName || ""}>
                    {role?.roleName}
                  </option>
                ))}
              </select>
            </div>
          );
        },
        Cell: ({ cell, row }) => {
          const role = row.original?.hrRole?.roleName || "N/A"; // Handle undefined
          return (
            <div className="w-full px-1">
              <span>{role}</span>
            </div>
          );
        },
        filterFn: (row, columnId, filterValue) => {
          const cellValue = row.getValue(columnId);
          if (!filterValue) return true;
          if (!cellValue) return false;

          return (
            cellValue.toString().toLowerCase() === filterValue.toLowerCase()
          );
        },
        filterSelectOptions: hrRoleData?.map((role) => role?.roleName || ""),
        filterVariant: "select",
      },

      {
        accessorKey: "department.departmentName",
        id: "department",
        minSize: 100,
        maxSize: 200,
        size: 120,
        grow: false,
        Header: ({ column, table }) => {
          return (
            <div className="flex flex-col gap-[2px]">
              <span
                className="ml-1 cursor-pointer"
                title="Clear Filter"
                onClick={() => {
                  column.setFilterValue("");
                }}
              >
                Department
              </span>
              <select
                value={column.getFilterValue() || ""}
                onChange={(e) => {
                  const deptName = e.target.value;
                  column.setFilterValue(deptName);
                }}
                className="font-normal h-[1.8rem] cursor-pointer bg-gray-50 rounded-md border border-gray-200 outline-none"
              >
                <option value="">Select</option>
                {deparmentsData?.map((department) => (
                  <option
                    key={department?._id}
                    value={department?.departmentName || ""}
                  >
                    {department?.departmentName}
                  </option>
                ))}
              </select>
            </div>
          );
        },
        Cell: ({ cell, row }) => {
          const department = row.original?.department?.departmentName || "N/A"; // Handle undefined
          return (
            <div className="w-full px-1">
              <span>{department}</span>
            </div>
          );
        },
        filterFn: (row, columnId, filterValue) => {
          const cellValue = row.getValue(columnId);
          if (!filterValue) return true;
          if (!cellValue) return false;
          return (
            cellValue.toString().toLowerCase() === filterValue.toLowerCase()
          );
        },
        filterSelectOptions: deparmentsData?.map(
          (dep) => dep?.departmentName || "",
        ),
        filterVariant: "select",
      },

      {
        accessorKey: "product.name",
        id: "product",
        minSize: 100,
        maxSize: 200,
        size: 120,
        grow: false,
        Header: ({ column, table }) => {
          const selectedDept = table.getColumn("department")?.getFilterValue();

          console.log("SELECTED DEPARTMENT", selectedDept);
          console.log("hrProductData hrProductData", hrProductData);

          const options = selectedDept
            ? hrProductData.filter((p) =>
                p.departments?.some((d) => d.departmentName === selectedDept),
              )
            : hrProductData;
          return (
            <div className="flex flex-col gap-[2px] w-full">
              <span
                className="ml-1 cursor-pointer"
                title="Clear Filter"
                onClick={() => column.setFilterValue("")}
              >
                Product
              </span>
              <select
                value={column.getFilterValue() || ""}
                onChange={(e) => column.setFilterValue(e.target.value)}
                className=" w-full font-normal h-[1.8rem] cursor-pointer bg-gray-50 rounded-md border border-gray-200 outline-none"
              >
                <option value="">Select</option>
                {options?.map((product) => (
                  <option key={product?._id} value={product?.name || ""}>
                    {product?.name}
                  </option>
                ))}
              </select>
            </div>
          );
        },
        Cell: ({ cell, row }) => {
          const product = row.original?.product?.name || "N/A";
          return (
            <div className="w-full px-1">
              <span>{product}</span>
            </div>
          );
        },
        filterFn: (row, columnId, filterValue) => {
          const cellValue = row.getValue(columnId);
          if (!filterValue) return true;
          if (!cellValue) return false;

          return (
            cellValue.toString().toLowerCase() === filterValue.toLowerCase()
          );
        },
        filterSelectOptions: hrProductData?.map(
          (product) => product?.name || "",
        ),
        filterVariant: "select",
      },

      // {
      //   accessorKey: "category",
      //   Header: ({ column }) => {
      //     return (
      //       <div className=" w-[130px] flex flex-col gap-[2px]">
      //         <span
      //           className="ml-1 cursor-pointer"
      //           title="Clear Filter"
      //           onClick={() => {
      //             column.setFilterValue("");
      //           }}
      //         >
      //           Category
      //         </span>
      //         <input
      //           type="search"
      //           value={column.getFilterValue() || ""}
      //           onChange={(e) => column.setFilterValue(e.target.value)}
      //           className="font-normal h-[1.8rem] w-[100%] px-2 cursor-pointer bg-gray-50 rounded-md border border-gray-200 outline-none"
      //         />
      //       </div>
      //     );
      //   },
      //   Cell: ({ cell, row }) => {
      //     const category = row.original.category;

      //     return (
      //       <div className="w-full h-full ">
      //         <div
      //           className="w-full h-full flex items-center justify-start "
      //           title={category}
      //         >
      //           <span className="cursor-pointer text-start  ">{category}</span>
      //         </div>
      //       </div>
      //     );
      //   },
      //   filterFn: (row, columnId, filterValue) => {
      //     const cellValue =
      //       row.original[columnId]?.toString().toLowerCase() || "";
      //     return cellValue.includes(filterValue.toLowerCase());
      //   },
      //   size: 180,
      //   minSize: 120,
      //   maxSize: 200,
      //   grow: false,
      // },
      {
        accessorKey: "software",
        Header: ({ column }) => {
          return (
            <div className=" w-[140px] flex flex-col gap-[2px]">
              <span
                className="ml-1 cursor-pointer"
                title="Clear Filter"
                onClick={() => {
                  column.setFilterValue("");
                }}
              >
                Task Title
              </span>
              <input
                type="search"
                value={column.getFilterValue() || ""}
                onChange={(e) => column.setFilterValue(e.target.value)}
                className="font-normal h-[1.8rem] w-[100%] px-2 cursor-pointer bg-gray-50 rounded-md border border-gray-200 outline-none"
              />
            </div>
          );
        },
        Cell: ({ cell, row }) => {
          const software = row.original.software;

          return (
            <div className="w-full h-full ">
              <div
                className="w-full h-full flex items-center justify-start "
                title={software}
              >
                <span className="cursor-pointer text-start  ">{software}</span>
              </div>
            </div>
          );
        },
        filterFn: (row, columnId, filterValue) => {
          const cellValue =
            row.original[columnId]?.toString().toLowerCase() || "";
          return cellValue.includes(filterValue.toLowerCase());
        },
        size: 250,
        minSize: 100,
        maxSize: 400,
        grow: false,
      },
      {
        accessorKey: "title",
        Header: ({ column }) => {
          return (
            <div className=" w-[480px] flex flex-col gap-[2px]">
              <span
                className="ml-1 cursor-pointer"
                title="Clear Filter"
                onClick={() => {
                  column.setFilterValue("");
                }}
              >
                Task Detail
              </span>
              <input
                type="search"
                value={column.getFilterValue() || ""}
                onChange={(e) => column.setFilterValue(e.target.value)}
                className="font-normal h-[1.8rem] w-[100%] px-2 cursor-pointer bg-gray-50 rounded-md border border-gray-200 outline-none"
              />
            </div>
          );
        },
        Cell: ({ cell, row }) => {
          const title = row.original.title || "";
          const productLink = row.original?.productLink || "";

          return (
            <div className="w-full h-full flex items-center gap-4">
              {/* Title – takes ~90% and shows as much text as possible */}
              <div className="flex-1 min-w-0 overflow-hidden">
                {productLink ? (
                  <Link
                    to={productLink}
                    target="_blank"
                    className="block text-[14px] text-blue-600 hover:underline truncate"
                    title={title} // full text on hover
                  >
                    {title}
                  </Link>
                ) : (
                  <div
                    className="text-[14px] text-blue-600 truncate cursor-default"
                    title={title}
                  >
                    {title}
                  </div>
                )}
              </div>

              {/* External link icon – fixed small width (~10%) */}
              {productLink && (
                <Link
                  to={productLink}
                  target="_blank"
                  className="flex-none"
                  title="Open link"
                >
                  <FiExternalLink className="w-5 h-5 text-gray-700 hover:text-blue-600 transition-colors" />
                </Link>
              )}
            </div>
          );
        },
        filterFn: (row, columnId, filterValue) => {
          if (!filterValue) return true;

          const cellValue =
            row.original[columnId]?.toString().toLowerCase() || "";

          // Split search text into words
          const words = filterValue.toLowerCase().trim().split(/\s+/); // split by spaces

          // Check every word exists in text
          return words.every((word) => cellValue.includes(word));
        },
        size: 580,
        minSize: 350,
        maxSize: 800,
        grow: false,
      },
      // User List
      ...userName.map((name) => ({
        accessorKey: `${name}`,
        // Header: `${name}`,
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
                {name}
              </span>
              <select
                value={column.getFilterValue() || ""}
                onChange={(e) => column.setFilterValue(e.target.value)}
                className="font-normal h-[1.8rem] w-[5.5rem] cursor-pointer bg-gray-50 rounded-md border border-gray-200 outline-none"
              >
                <option value="">Select</option>
                <option value="Yes">Yes</option>
                <option value="No">No</option>
              </select>
            </div>
          );
        },
        Cell: ({ row }) => {
          const matchedUser = row.original.users?.find(
            (u) => u?.user?.name === name,
          );

          const [status, setStatus] = useState(matchedUser?.status || "");
          const [isUpdating, setIsUpdating] = useState(false);

          const handleStatus = async () => {
            if (isUpdating) return;

            const newStatus = status === "Yes" ? "No" : "Yes";

            setIsUpdating(true);

            try {
              const status = await updateUserStatus(
                row.original._id,
                matchedUser?._id,
                newStatus,
              );

              if (status === 200) {
                setStatus(newStatus);
              }
            } catch (error) {
              console.error("Failed to update status:", error);
            } finally {
              setIsUpdating(false);
            }
          };

          return (
            <div className="w-full h-full flex items-center justify-center">
              {status && (
                <button
                  type="button"
                  disabled={isUpdating}
                  onClick={handleStatus}
                  className={`min-w-[55px] px-3 py-1 font-semibold rounded-full transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed ${
                    status === "Yes"
                      ? "  text-green-500 hover:bg-green-100"
                      : status === "No"
                      ? "  text-red-500 hover:bg-red-100"
                      : ""
                  }`}
                >
                  {isUpdating ? (
                    <span className="flex items-center justify-center gap-1">
                      <span className="animate-spin h-3 w-3 border-2 border-current border-t-transparent rounded-full" />
                    </span>
                  ) : (
                    status || " "
                  )}
                </button>
              )}
            </div>
          );
        },
        size: 100,
        minSize: 80,
        maxSize: 160,
        grow: false,
        filterFn: (row, columnId, filterValue) => {
          const status = row.original.users?.find(
            (u) => u?.user?.name === name,
          )?.status;

          return status === filterValue || filterValue === "";
        },
        filterSelectOptions: ["Yes", "No"],
        filterVariant: "select",
      })),

      // <-----Action------>
      {
        accessorKey: "actions",
        header: "Actions",
        Cell: ({ cell, row }) => {
          const docLink = row?.original?.docLink || "";

          const copyToClipboard = async (id) => {
            const origin = window.location.origin;

            await navigator.clipboard.writeText(`${origin}/temp/${id}`);
            toast.success("Copied Successfully!");
          };

          return (
            <div className="flex items-center justify-center gap-2 w-full h-full">
              {/* <span
                className=""
                title="Copy URL"
                onClick={() => {
                  copyToClipboard(row.original._id);
                }}
              >
                <LuLink className="h-6 w-6 cursor-pointer text-amber-500 hover:text-amber-600" />
              </span> */}

              <span
                className=""
                title="Copy Task"
                onClick={() => {
                  handleCopyTask(row.original._id);
                }}
              >
                <GrCopy className="h-6 w-6 cursor-pointer text-sky-500 hover:text-sky-600" />
              </span>

              {(isAdmin(auth?.user) ||
                hasSubrole(auth?.user, "HR", "Edit")) && (
                <span
                  className=""
                  title="Edit Task"
                  onClick={() => {
                    setTaskId(row.original._id);
                    setShowAddTask(true);
                  }}
                >
                  <RiEdit2Line className="h-6 w-6 cursor-pointer text-green-500 hover:text-green-600" />
                </span>
              )}

              {(isAdmin(auth?.user) ||
                hasSubrole(auth?.user, "HR", "Delete")) && (
                <span
                  className="text-[1rem] cursor-pointer"
                  onClick={() => handleDeleteTaskConfirmation(row.original._id)}
                  title="Delete Task!"
                >
                  <AiTwotoneDelete className="h-5 w-5 text-red-500 hover:text-red-600 " />
                </span>
              )}

              {/* <span>
                {docLink ? (
                  <a
                    href={docLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Open Google Drive link"
                    className="text-orange-600 hover:text-orange-700"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <FaGoogleDrive className="h-5 w-5" />
                  </a>
                ) : (
                  <span
                    title="No Google Drive link added"
                    className="text-gray-400 cursor-not-allowed"
                  >
                    <FaGoogleDrive className="h-5 w-5" />
                  </span>
                )}
              </span> */}
            </div>
          );
        },
        size:
          isAdmin(auth?.user) ||
          hasSubrole(auth?.user, "HR", "Edit") ||
          hasSubrole(auth?.user, "HR", "Delete")
            ? 120
            : 80,
      },
    ],
    // eslint-disable-next-line
   [userName, users, auth, taskData, deparmentsData, hrRoleData, hrProductData, columnVisibility],
  );

const handleClearFilters = () => {
  table.setColumnFilters([]);
  table.setGlobalFilter("");
  setDepartmentFilter("");
  setProductFilter("");          // ← add this
  setActive1("");
};;

  const table = useMaterialReactTable({
    columns,
    data: taskData || [],

    enableRowOrdering: columnVisibility.move,
    enableRowNumbers: columnVisibility.numbering,
    enableRowSelection: columnVisibility.selection,
    enableSorting: false,

    onRowSelectionChange: setRowSelection,
    state: { rowSelection, columnVisibility },
    onColumnVisibilityChange: setColumnVisibility,
    enableBatchRowSelection: true,

    getRowId: (row) => row._id,

    enableStickyHeader: true,
    enableStickyFooter: true,
    muiTableContainerProps: { sx: { maxHeight: "850px" } },
    enableColumnActions: false,
    enableColumnFilters: false,

    enableGlobalFilter: true,

    enableColumnResizing: true,
    enableTopToolbar: true,
    enableBottomToolbar: true,
    enablePagination: true,
    initialState: {
      pagination: { pageSize: 100 },
      // pageSize: 20,
      density: "compact",
    },

    muiRowDragHandleProps: ({ table }) => ({
      onDragEnd: async () => {
        const { draggingRow, hoveredRow } = table.getState();

        if (!draggingRow || !hoveredRow) return;

        const updatedData = [...taskData];

        updatedData.splice(
          hoveredRow.index,
          0,
          updatedData.splice(draggingRow.index, 1)[0],
        );

        setTaskData(updatedData);

        try {
          await axios.put(
            `${process.env.REACT_APP_API_URL}/api/v1/hr/reorder`,
            {
              taskIds: updatedData.map((row) => row._id),
            },
          );
          toast.success("Reordered Successfully!");
        } catch (error) {
          console.error(error);
        }
      },
    }),

    muiTableHeadCellProps: {
      style: {
        fontWeight: "600",
        fontSize: "14px",
        backgroundColor: "#E5E7EB",
        color: "#000",
        padding: ".7rem 0.3rem",
      },
    },
    muiTableBodyCellProps: {
      sx: {
        border: "1px solid rgba(203, 201, 201, 0.5)",
      },
    },
    muiTableProps: {
      sx: {
        "& .MuiTableHead-root": {
          backgroundColor: "#f0f0f0",
        },
        tableLayout: "auto",
        fontSize: "13px",
        caption: {
          captionSide: "top",
        },
      },
    },
  });

  const renderColumnControls = () => (
    <div className="flex flex-col gap-3 bg-white rounded-md border p-4">
      {Object.keys(columnVisibility)?.map((column) => (
        <div key={column} className="flex items-center">
          <label className="flex items-center">
            <input
              type="checkbox"
              checked={columnVisibility[column]}
              onChange={() => toggleColumnVisibility(column)}
              className="mr-2 accent-orange-600 h-4 w-4"
            />
            {column}
          </label>
        </div>
      ))}
    </div>
  );

  // -----------Handle Close Outsite
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        closeProject.current &&
        !closeProject.current.contains(event.target)
      ) {
        setShowDepartment(false);
        setShowHrRoles(false);
        setShowManageMenu(false); // ← add this
        setShowColumn(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const [fLoading, setFLoading] = useState(false);

  // Import CSV File
  // --------------Import Job data------------>
  const importJobData = async (file) => {
    setFLoading(true);
    if (!file) {
      toast.error("File is required!");
      setFLoading(false);
      return;
    }

    const formData = new FormData();
    formData.append("file", file);

    try {
      const { data } = await axios.post(
        `${process.env.REACT_APP_API_URL}/api/v1/hr/import`,
        formData,
        {
          headers: {
            "Content-Type": "multipart/form-data",
          },
        },
      );

      if (data) {
        getAllTasks();
        toast.success(data?.message);
      }
    } catch (error) {
      console.error("Error importing data:", error);
      toast.error(error?.response?.data?.message || "Failed to import data");
    } finally {
      setFLoading(false);
    }
  };

  // a little function to help us with reordering the result
  const reorder = (list, startIndex, endIndex) => {
    const result = Array.from(list);
    const [removed] = result.splice(startIndex, 1);
    result.splice(endIndex, 0, removed);

    return result;
  };

  //  -----------Handle drag end--------// ---------- Users drag end ----------
  const handleUserOnDragEnd = (event) => {
    if (event.canceled) return;

    setUserName((items) => {
      const newOrder = move(items, event);
      localStorage.setItem("hr_usernamesOrder", JSON.stringify(newOrder));
      return newOrder;
    });
  };

  // ---------- Departments drag end ----------
  const handleDepartmentOnDragEnd = (event) => {
    if (event.canceled) return;

    setDepartmentData((items) => {
      const newOrder = move(items, event);
      localStorage.setItem(
        "hr_departmentsOrder",
        JSON.stringify(newOrder.map((d) => d._id)),
      );
      return newOrder;
    });
  };













    // ---------- Products drag end ----------
  const visibleProducts = hrProductData.filter((p) =>
    p.departments?.some((d) => d.departmentName === departmentFilter),
  );

  const handleProductOnDragEnd = (event) => {
    if (event.canceled) return;

    const visibleIds = visibleProducts.map((p) => p._id);
    const newVisibleIds = move(visibleIds, event);

    setHrProductData((items) => {
      const byId = new Map(items.map((p) => [p._id, p]));
      const visible = new Set(visibleIds);
      let next = 0;

      // Visible products take their new order, hidden ones keep their slots
      const newOrder = items.map((p) =>
        visible.has(p._id) ? byId.get(newVisibleIds[next++]) : p,
      );

      localStorage.setItem(
        "hr_productsOrder",
        JSON.stringify(newOrder.map((p) => p._id)),
      );
      return newOrder;
    });
  };













  // --------------Job_Holder Length---------->

  const getJobHolderCount = (name) => {
    let yesCount = 0;

    taskData?.forEach((task) => {
      task?.users?.forEach((u) => {
        if (u?.user?.name === name && u?.status === "Yes") {
          yesCount++;
        }
      });
    });

    return yesCount;
  };

  const setColumnFromOutsideTable = (colKey, filterVal) => {
    const col = table.getColumn(colKey);
    if (col) {
      col.setFilterValue(filterVal || undefined);
    }
  };

  return (
    <>
      <div className=" relative w-full h-full overflow-y-auto py-4 px-2 sm:px-4">
        <div className="flex fles-start sm:items-center sm:justify-between flex-col sm:flex-row gap-4 mb-3">
          <div className="flex items-center gap-4 justify-start ">
            <h1 className="text-xl sm:text-2xl font-semibold tracking-wide text-gray-800 relative before:absolute before:left-0 before:-bottom-1.5 before:h-[3px] before:w-10 before:bg-orange-500 before:transition-all before:duration-300 hover:before:w-16">
              HR
            </h1>

            <span
              className={`p-1 rounded-full hover:shadow-lg transition duration-200 ease-in-out transform hover:scale-105 bg-gradient-to-r from-orange-500 to-yellow-600 cursor-pointer border border-transparent hover:border-blue-400  hover:rotate-180 `}
              onClick={() => {
                handleClearFilters();
              }}
              title="Clear filters"
            >
              <IoClose className="h-4 sm:h-6 w-4 sm:w-6 text-white" />
            </span>
            <span className="mt-3">
              <QuickAccess />
            </span>
            {isAdmin(auth?.user) && (
              <span className=" ">
                {" "}
                <OverviewForPages />{" "}
              </span>
            )}

            {isAdmin(auth?.user) && (
              <div className="flex justify-center items-center  gap-2 ">
                <span
                  className={` p-1 rounded-md hover:shadow-md   bg-gray-50 cursor-pointer border ${
                    showEdit && "bg-orange-500 text-white"
                  }`}
                  onClick={() => {
                    setShowEdit(!showEdit);
                  }}
                  title="Edit Multiple Jobs"
                >
                  <MdOutlineModeEdit className="h-6 w-6  cursor-pointer" />
                </span>

                <span
                  className={` p-1 rounded-md hover:shadow-md bg-gray-50   cursor-pointer border  ${
                    showJobHolder && "bg-orange-500 text-white"
                  }`}
                  onClick={() => {
                    setShowJobHolder((prev) => !prev);
                  }}
                  title="Filter by Job Holder"
                >
                  <IoBriefcaseOutline className="h-6 w-6  cursor-pointer " />
                </span>
              </div>
            )}





                  {/* Separator */}
      <span className="flex-none text-gray-300 select-none">|</span>

      {/* ── Departments ── */}
      {deparmentsData?.length > 0 && (
        <div className="flex-1 min-w-0 overflow-x-auto hidden1">
          <DragDropProvider onDragEnd={handleDepartmentOnDragEnd}>
            <div className="flex items-center gap-2 whitespace-nowrap">
              {/* All – not draggable */}
              <div
                className={`px-2.5 py-1 rounded-md cursor-pointer text-[13px] font-medium transition-colors flex-none
                  ${
                    !departmentFilter
                      ? "bg-orange-500 text-white"
                      : "bg-gray-200 text-gray-700 hover:bg-gray-300"
                  }`}
                onClick={() => {
                  setDepartmentFilter("");
                  setProductFilter("");                       // clear product filter
                  setColumnFromOutsideTable("department", "");
                  table.getColumn("product")?.setFilterValue("");
                }}
              >
                All
              </div>

              {deparmentsData.map((dep, index) => {
                const name = dep.departmentName;
                const isActive = departmentFilter === name;

                return (
                  <SortableDepartment
                    key={dep._id}
                    id={dep._id}
                    index={index}
                    className={`px-2.5 py-1 rounded-md !cursor-pointer text-[13px] font-medium transition-colors flex-none
                      ${
                        isActive
                          ? "bg-orange-500 text-white"
                          : "bg-gray-200 text-gray-700 hover:bg-gray-300"
                      }`}
                    onClick={() => {
                      setDepartmentFilter((prev) => {
                        const isSame = prev === name;
                        const newValue = isSame ? "" : name;

                        setColumnFromOutsideTable("department", newValue);
                        table.getColumn("product")?.setFilterValue("");
                        setProductFilter("");                 // clear product filter

                        return newValue;
                      });
                    }}
                  >
                    {name}
                  </SortableDepartment>
                );
              })}
            </div>
          </DragDropProvider>
        </div>
      )}
          </div>

          {/* ---------Template Buttons */}
          <div className="flex items-center gap-4 sm:w-fit w-full justify-end sm:justify-normal">
            {/* Hide & Show */}
            <div className=" hidden sm:flex relative">
              <div
                className={` p-1 rounded-md hover:shadow-md bg-gray-50 cursor-pointer border ${
                  showcolumn && "bg-orange-500 text-white"
                }`}
                onClick={() => setShowColumn(!showcolumn)}
              >
                {showcolumn ? (
                  <GoEyeClosed className="text-[22px]" />
                ) : (
                  <GoEye className="text-[22px]" />
                )}
              </div>
              {showcolumn && (
                <div
                  ref={closeProject}
                  className="absolute top-10 right-8 z-50 w-[12rem]"
                >
                  {renderColumnControls()}
                </div>
              )}
            </div>

            <div className="relative">
              <button
                onClick={() => setOpen(true)}
                className="px-3 py-2 border rounded-lg"
              >
                Sort
              </button>

              {open && (
                <div className="absolute top-full left-0 mt-2 w-[320px] bg-white rounded-xl shadow-xl border border-gray-200 z-50">
                  <div className="p-4">
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="font-semibold text-gray-800">Sort By</h3>

                      <button
                        onClick={() => setOpen(false)}
                        className="text-gray-500 hover:text-gray-700"
                      >
                        ✕
                      </button>
                    </div>

                    <div className="space-y-3">
                      {availableSorts.map((item) => {
                        const selected = sortFields.find(
                          (x) => x.field === item.value,
                        );

                        return (
                          <div
                            key={item.value}
                            className="flex items-center justify-between"
                          >
                            <label className="flex items-center gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={!!selected}
                                onChange={() => handleFieldToggle(item.value)}
                                className="h-4 w-4"
                              />

                              <span className="text-sm text-gray-700">
                                {item.label}
                              </span>
                            </label>

                            {selected && (
                              <select
                                value={selected.direction}
                                onChange={(e) =>
                                  handleDirectionChange(
                                    item.value,
                                    e.target.value,
                                  )
                                }
                                className="border rounded-md px-2 py-1 text-sm"
                              >
                                <option value="asc">Asc</option>

                                <option value="desc">Desc</option>
                              </select>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <button
                      onClick={() => {
                        getAllTasks();
                      }}
                      className="w-full mt-4 bg-blue-600 hover:bg-blue-700 text-white rounded-lg py-2 text-sm font-medium"
                    >
                      Apply
                    </button>
                  </div>
                </div>
              )}
            </div>

            {isAdmin(auth?.user) && (
              <div className="flex items-center justify-end gap-2">
                <form>
                  <input
                    type="file"
                    name="file"
                    onChange={(e) => importJobData(e.target.files[0])}
                    accept=".csv, .xlsx"
                    id="importTasksHR"
                    className="hidden"
                  />
                  <label
                    htmlFor="importTasksHR"
                    className={`${
                      style.button1
                    } !bg-gray-100 !shadow-none text-black hidden sm:flex  hover:bg-orange-500 text-[15px] bg-gradient-to-bl from-[#ffe4e6]  to-[#d8d8d8] ${
                      fLoading ? "cursor-not-allowed opacity-90" : ""
                    }`}
                    style={{ padding: ".4rem 1.1rem", color: "#000" }}
                    title={"Import csv or excel file!"}
                    onClick={(e) => fLoading && e.preventDefault()}
                  >
                    {fLoading ? (
                      <TbLoader className="h-6 w-6 animate-spin text-black" />
                    ) : (
                      "Import"
                    )}
                  </label>
                </form>

                {/* ========== GROUPED MANAGE MENU ========== */}
                {/* ========== GROUPED MANAGE MENU ========== */}
                <div className="relative hidden sm:flex">
                  <button
                    onClick={() => {
                      setShowDepartment(false);
                      setShowHrRoles(false);
                      setShowHrProducts(false);
                      setShowManageMenu((prev) => !prev);
                    }}
                    className={`${style.button1} text-[15px] flex items-center gap-1.5`}
                    style={{ padding: ".4rem 1rem" }}
                  >
                    Manage
                    {showManageMenu ? (
                      <IoIosArrowUp className="h-4 w-4" />
                    ) : (
                      <IoIosArrowDown className="h-4 w-4" />
                    )}
                  </button>

                  {showManageMenu && (
                    <div
                      ref={closeProject}
                      className="absolute top-11 right-0 z-[99] w-[340px] bg-white border border-gray-200 rounded-2xl shadow-2xl overflow-hidden"
                    >
                      {/* Header */}
                      <div className="px-4 py-3 border-b border-gray-100 bg-gradient-to-r from-orange-50 to-amber-50">
                        <h3 className="text-sm font-semibold text-gray-800">
                          Manage HR Settings
                        </h3>
                        <p className="text-xs text-gray-500 mt-0.5">
                          Departments, Roles & Products
                        </p>
                      </div>

                      {/* ---------- DEPARTMENTS ---------- */}
                      <div className="border-b border-gray-100">
                        <div
                          className={`flex items-center justify-between px-4 py-3 cursor-pointer transition-colors ${
                            showDepartment
                              ? "bg-orange-50/70"
                              : "hover:bg-gray-50"
                          }`}
                          onClick={() => setShowDepartment((prev) => !prev)}
                        >
                          <div className="flex items-center gap-2.5">
                            <div
                              className={`w-1.5 h-1.5 rounded-full ${
                                showDepartment ? "bg-orange-500" : "bg-gray-300"
                              }`}
                            />
                            <span
                              className={`text-sm font-medium ${
                                showDepartment
                                  ? "text-orange-700"
                                  : "text-gray-800"
                              }`}
                            >
                              Departments
                            </span>
                            <span className="text-xs text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded-full">
                              {deparmentsData?.length || 0}
                            </span>
                          </div>
                          {showDepartment ? (
                            <IoIosArrowUp className="h-4 w-4 text-orange-600" />
                          ) : (
                            <IoIosArrowDown className="h-4 w-4 text-gray-500" />
                          )}
                        </div>

                        {showDepartment && (
                          <div className="px-3 pb-3 space-y-1.5 max-h-[200px] overflow-y-auto">
                            {deparmentsData?.length > 0 ? (
                              deparmentsData.map((department) => (
                                <div
                                  key={department._id}
                                  className="group flex items-center justify-between gap-2 rounded-lg border border-gray-100 bg-white px-3 py-2 hover:border-orange-200 hover:bg-orange-50/40 transition-all"
                                >
                                  <p className="text-[13px] text-gray-700 truncate flex-1">
                                    {department?.departmentName}
                                  </p>
                                  <div className="flex items-center gap-1.5 opacity-70 group-hover:opacity-100 transition-opacity">
                                    <button
                                      onClick={() => {
                                        setDepartmentId(department._id);
                                        setIshandleDepartment(true);
                                        setShowManageMenu(false);
                                      }}
                                      title="Edit Department"
                                      className="p-1 rounded-md hover:bg-sky-100 text-sky-600"
                                    >
                                      <MdOutlineEdit className="h-4 w-4" />
                                    </button>
                                    <button
                                      onClick={() =>
                                        handleDeleteConfirmation(department._id)
                                      }
                                      title="Delete Department"
                                      className="p-1 rounded-md hover:bg-red-100 text-red-500"
                                    >
                                      <AiTwotoneDelete className="h-4 w-4" />
                                    </button>
                                  </div>
                                </div>
                              ))
                            ) : (
                              <p className="text-xs text-gray-400 text-center py-3">
                                No departments yet
                              </p>
                            )}

                            <button
                              onClick={() => {
                                setIshandleDepartment(true);
                                setShowManageMenu(false);
                              }}
                              className="w-full mt-1.5 flex items-center justify-center gap-1.5 text-sm py-2 rounded-lg bg-orange-500 text-white hover:bg-orange-600 font-medium transition-colors shadow-sm"
                            >
                              + Add Department
                            </button>
                          </div>
                        )}
                      </div>

                      {/* ---------- ROLES ---------- */}
                      <div className="border-b border-gray-100">
                        <div
                          className={`flex items-center justify-between px-4 py-3 cursor-pointer transition-colors ${
                            showHrRoles ? "bg-orange-50/70" : "hover:bg-gray-50"
                          }`}
                          onClick={() => setShowHrRoles((prev) => !prev)}
                        >
                          <div className="flex items-center gap-2.5">
                            <div
                              className={`w-1.5 h-1.5 rounded-full ${
                                showHrRoles ? "bg-orange-500" : "bg-gray-300"
                              }`}
                            />
                            <span
                              className={`text-sm font-medium ${
                                showHrRoles
                                  ? "text-orange-700"
                                  : "text-gray-800"
                              }`}
                            >
                              Roles
                            </span>
                            <span className="text-xs text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded-full">
                              {hrRoleData?.length || 0}
                            </span>
                          </div>
                          {showHrRoles ? (
                            <IoIosArrowUp className="h-4 w-4 text-orange-600" />
                          ) : (
                            <IoIosArrowDown className="h-4 w-4 text-gray-500" />
                          )}
                        </div>

                        {showHrRoles && (
                          <div className="px-3 pb-3 space-y-1.5 max-h-[200px] overflow-y-auto">
                            {hrRoleData?.length > 0 ? (
                              hrRoleData.map((role) => (
                                <div
                                  key={role._id}
                                  className="group flex items-center justify-between gap-2 rounded-lg border border-gray-100 bg-white px-3 py-2 hover:border-orange-200 hover:bg-orange-50/40 transition-all"
                                >
                                  <p className="text-[13px] text-gray-700 truncate flex-1">
                                    {role?.roleName}
                                  </p>
                                  <div className="flex items-center gap-1.5 opacity-70 group-hover:opacity-100 transition-opacity">
                                    <button
                                      onClick={() => {
                                        setHrRole(role);
                                        setIsHandleHrRole(true);
                                        setShowManageMenu(false);
                                      }}
                                      title="Edit Role"
                                      className="p-1 rounded-md hover:bg-sky-100 text-sky-600"
                                    >
                                      <MdOutlineEdit className="h-4 w-4" />
                                    </button>
                                    <button
                                      onClick={() =>
                                        handleDeleteRoleConfirmation(role._id)
                                      }
                                      title="Delete Role"
                                      className="p-1 rounded-md hover:bg-red-100 text-red-500"
                                    >
                                      <AiTwotoneDelete className="h-4 w-4" />
                                    </button>
                                  </div>
                                </div>
                              ))
                            ) : (
                              <p className="text-xs text-gray-400 text-center py-3">
                                No roles yet
                              </p>
                            )}

                            <button
                              onClick={() => {
                                setIsHandleHrRole(true);
                                setShowManageMenu(false);
                              }}
                              className="w-full mt-1.5 flex items-center justify-center gap-1.5 text-sm py-2 rounded-lg bg-orange-500 text-white hover:bg-orange-600 font-medium transition-colors shadow-sm"
                            >
                              + Add Role
                            </button>
                          </div>
                        )}
                      </div>

                      {/* ---------- PRODUCTS ---------- */}
                      <div>
                        <div
                          className={`flex items-center justify-between px-4 py-3 cursor-pointer transition-colors ${
                            showHrProducts
                              ? "bg-orange-50/70"
                              : "hover:bg-gray-50"
                          }`}
                          onClick={() => setShowHrProducts((prev) => !prev)}
                        >
                          <div className="flex items-center gap-2.5">
                            <div
                              className={`w-1.5 h-1.5 rounded-full ${
                                showHrProducts ? "bg-orange-500" : "bg-gray-300"
                              }`}
                            />
                            <span
                              className={`text-sm font-medium ${
                                showHrProducts
                                  ? "text-orange-700"
                                  : "text-gray-800"
                              }`}
                            >
                              Products
                            </span>
                            <span className="text-xs text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded-full">
                              {hrProductData?.length || 0}
                            </span>
                          </div>
                          {showHrProducts ? (
                            <IoIosArrowUp className="h-4 w-4 text-orange-600" />
                          ) : (
                            <IoIosArrowDown className="h-4 w-4 text-gray-500" />
                          )}
                        </div>

                        {showHrProducts && (
                          <div className="px-3 pb-3 space-y-1.5 max-h-[200px] overflow-y-auto">
                            {hrProductData?.length > 0 ? (
                              hrProductData.map((product) => (
                                <div
                                  key={product._id}
                                  className="group flex items-center justify-between gap-2 rounded-lg border border-gray-100 bg-white px-3 py-2 hover:border-orange-200 hover:bg-orange-50/40 transition-all"
                                >
                                  <p className="text-[13px] text-gray-700 truncate flex-1">
                                    {product?.name}
                                  </p>
                                  <div className="flex items-center gap-1.5 opacity-70 group-hover:opacity-100 transition-opacity">
                                    <button
                                      onClick={() => {
                                        setHrProduct(product);
                                        setIsHandleHrProduct(true);
                                        setShowManageMenu(false);
                                      }}
                                      title="Edit Product"
                                      className="p-1 rounded-md hover:bg-sky-100 text-sky-600"
                                    >
                                      <MdOutlineEdit className="h-4 w-4" />
                                    </button>
                                    <button
                                      onClick={() =>
                                        handleDeleteProductConfirmation(
                                          product._id,
                                        )
                                      }
                                      title="Delete Product"
                                      className="p-1 rounded-md hover:bg-red-100 text-red-500"
                                    >
                                      <AiTwotoneDelete className="h-4 w-4" />
                                    </button>
                                  </div>
                                </div>
                              ))
                            ) : (
                              <p className="text-xs text-gray-400 text-center py-3">
                                No products yet
                              </p>
                            )}

                            <button
                              onClick={() => {
                                setIsHandleHrProduct(true);
                                setShowManageMenu(false);
                              }}
                              className="w-full mt-1.5 flex items-center justify-center gap-1.5 text-sm py-2 rounded-lg bg-orange-500 text-white hover:bg-orange-600 font-medium transition-colors shadow-sm"
                            >
                              + Add Product
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            <button
              className={`${style.button1} text-[15px] `}
              onClick={() => setShowAddTask(true)}
              style={{ padding: ".4rem 1rem" }}
            >
              Add Task
            </button>
          </div>
        </div>

        {copyLoad && (
          <div className="pb-5">
            <div class="loader"></div>
          </div>
        )}

        {/* ----------Job_Holder Summery Filters---------- */}
{showJobHolder && isAdmin(auth?.user) && (
  <>
    <div className="w-full py-2 flex items-center gap-3">
      {/* ── Users ── */}
      <div className="flex-none max-w-[80%] overflow-x-auto hidden1">
        <DragDropProvider onDragEnd={handleUserOnDragEnd}>
          <div className="flex items-center gap-3 whitespace-nowrap">
            {/* All – not draggable */}
            <div
              className={`py-1 rounded-tl-md w-fit rounded-tr-md px-1 cursor-pointer font-[500] text-[14px] ${
                active1 === "All" &&
                "border-b-2 text-orange-600 border-orange-600"
              }`}
              onClick={() => {
                setActive1("All");
                userName.forEach((u) =>
                  setColumnFromOutsideTable(u, ""),
                );
              }}
            >
              All
            </div>

            {userName
              .filter((user) => getJobHolderCount(user) !== 0)
              .map((user, index) => (
                <SortableUser
                  key={user}
                  id={user}
                  index={index}
                  className={`py-1 rounded-tl-md w-fit rounded-tr-md px-1 !cursor-pointer font-[500] text-[14px] ${
                    active1 === user &&
                    "border-b-2 text-orange-600 border-orange-600"
                  }`}
                  onClick={() => {
                    setActive1(user);
                    userName.forEach((u) =>
                      setColumnFromOutsideTable(u, ""),
                    );
                    setColumnFromOutsideTable(user, "Yes");
                  }}
                >
                  {user} ({getJobHolderCount(user)})
                </SortableUser>
              ))}
          </div>
        </DragDropProvider>
      </div>



      {/* Separator */}
      {shouldShowProductFilter && (
        <span className="flex-none text-gray-300 select-none">|</span>
      )}

      {/* ── Products ── (filtered by selected department, same logic as column) */}
            {/* ── Products ── (filtered by selected department) */}
      {shouldShowProductFilter && (
        <div className="flex-1 min-w-0 overflow-x-auto">
          <DragDropProvider onDragEnd={handleProductOnDragEnd}>
            <div className="flex items-center gap-2 whitespace-nowrap">
              {/* All – not draggable */}
              <div
                className={`px-2.5 py-1 rounded-md cursor-pointer text-[13px] font-medium transition-colors flex-none
                  ${
                    !productFilter
                      ? "bg-orange-500 text-white"
                      : "bg-gray-200 text-gray-700 hover:bg-gray-300"
                  }`}
                onClick={() => {
                  setProductFilter("");
                  setColumnFromOutsideTable("product", "");
                }}
              >
                All
              </div>

              {visibleProducts.map((product, index) => {
                const name = product.name;
                const isActive = productFilter === name;

                return (
                  <SortableDepartment
                    key={product._id}
                    id={product._id}
                    index={index}
                    className={`px-2.5 py-1 rounded-md !cursor-pointer text-[13px] font-medium transition-colors flex-none
                      ${
                        isActive
                          ? "bg-orange-500 text-white"
                          : "bg-gray-200 text-gray-700 hover:bg-gray-300"
                      }`}
                    onClick={() => {
                      const newValue = isActive ? "" : name;
                      setProductFilter(newValue);
                      setColumnFromOutsideTable("product", newValue);
                    }}
                  >
                    {name}
                  </SortableDepartment>
                );
              })}
            </div>
          </DragDropProvider>
        </div>
      )}
    </div>

    <hr className="mb-1 bg-gray-300 w-full h-[1px]" />
  </>
)}

        {/* Update Bulk Jobs */}
        {showEdit && (
          <div className="w-full  p-4 ">
            <form
              onSubmit={updateBulkRows}
              className="w-full grid grid-cols-12 gap-4 max-2xl:grid-cols-8  "
            >
              <div className="">
                <select
                  name="hrRole"
                  value={updates.hrRole}
                  onChange={handle_on_change_update}
                  className={`${style.input} w-full`}
                >
                  <option value="empty">Role</option>
                  {hrRoleData?.map((el, i) => (
                    <option value={el._id} key={i}>
                      {el.roleName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="">
                <select
                  name="department"
                  value={updates.department}
                  onChange={handle_on_change_update}
                  className={`${style.input} w-full`}
                >
                  <option value="empty">Department</option>
                  {deparmentsData?.map((el, i) => (
                    <option value={el._id} key={i}>
                      {el.departmentName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="inputBox w-full">
                <input
                  name="category"
                  type="text"
                  value={updates.category}
                  onChange={handle_on_change_update}
                  className={`${style.input} w-full `}
                />
                <span>Category</span>
              </div>

              <div className="inputBox w-full">
                <input
                  name="software"
                  type="text"
                  value={updates.software}
                  onChange={handle_on_change_update}
                  className={`${style.input} w-full `}
                />
                <span>Software</span>
              </div>

              <div className="inputBox w-full">
                <input
                  name="title"
                  type="text"
                  value={updates.title}
                  onChange={handle_on_change_update}
                  className={`${style.input} w-full `}
                  // placeholder="Company Name"
                />
                <span>Title</span>
              </div>

              {users
                ?.filter((el) => columnVisibility[el.name])
                .map(({ name, _id }) => {
                  return (
                    <div className="row-start-2 ">
                      {/* <span>{name}</span> */}
                      <select
                        name={_id}
                        value={updates[_id]}
                        onChange={handle_on_change_update}
                        className={`${style.input} w-full`}
                      >
                        {/* <option value="empty">{name}</option> */}
                        <option value="">{name}</option>
                        <option value="Yes">Yes</option>
                        <option value="No">No</option>
                      </select>
                    </div>
                  );
                })}

              <div className="w-full flex items-center justify-end row-start-3 col-span-1   ">
                <button
                  className={`${style.button1} text-lg h-10 w-full bg-gradient-to-r from-orange-600    to-[#fb923c]  `}
                  type="submit"
                  disabled={isUpdating}
                  style={{ padding: ".5rem  " }}
                >
                  {isUpdating ? (
                    <TbLoader2 className="h-5 w-5 animate-spin text-white" />
                  ) : (
                    <span className=" flex gap-1 items-center   ">
                      {" "}
                      <MdOutlineSaveAlt className="mb-1" /> Save
                    </span>
                  )}
                </button>
              </div>
            </form>
            <hr className="mb-1 bg-gray-300 w-full h-[1px] mt-4" />
          </div>
        )}

        {/* -----------------Table Detail----------- */}
        <div className="w-full h-full">
          {isloading ? (
            <div className="flex items-center justify-center w-full h-screen px-4 py-4">
              <Loader />
            </div>
          ) : (
            <div className="w-full min-h-[10vh] relative ">
              <div className="h-full hidden1 overflow-y-auto relative">
                <MaterialReactTable table={table} />
              </div>
            </div>
          )}
        </div>

        {/* -----------------Handle HR Tasks--------------- */}
        {showAddTask && (
          <div className="fixed top-0 left-0 z-[999] w-full h-full py-4 px-4 bg-gray-300/70 flex items-center justify-center">
            <div className="  w-[65%] h-[85%] ">
              <HandleHRModal
                setShowAddTask={setShowAddTask}
                users={users}
                taskId={taskId}
                setTaskId={setTaskId}
                getAllTasks={getAllTasks}
                deparmentsData={deparmentsData}
                hrRoleData={hrRoleData}
                hrProductData={hrProductData}
              />
            </div>
          </div>
        )}

        {/* -----------------Handle HR Roles--------------- */}
        {isHandleHrRole && (
          <div className="fixed top-0 left-0 z-[999] w-full h-full py-4 px-4 bg-gray-300/70 flex items-center justify-center">
            <div className="w-[32rem]">
              <HandleHrRoleModal
                setIshandleDepartment={setIsHandleHrRole}
                fetchAllHrRoles={fetchAllHrRoles}
                hrRole={hrRole}
                setHrRole={setHrRole}
                getAllTasks={getAllTasks}
              />
            </div>
          </div>
        )}

        {/* -----------------Handle HR Products--------------- */}
        {isHandleHrProduct && (
          <div className="fixed top-0 left-0 z-[999] w-full h-full py-4 px-4 bg-gray-300/70 flex items-center justify-center">
            <div className="w-[32rem]">
              <HandleHrProductModal
                setIsHandleHrProduct={setIsHandleHrProduct}
                fetchAllHrProducts={fetchAllHrProducts}
                hrProduct={hrProduct}
                setHrProduct={setHrProduct}
                getAllTasks={getAllTasks}
                deparmentsData={deparmentsData}
              />
            </div>
          </div>
        )}

        {/* -----------------Handle Departments--------------- */}
        {ishandleDepartment && (
          <div className="fixed top-0 left-0 z-[999] w-full h-full py-4 px-4 bg-gray-300/70 flex items-center justify-center">
            <div className="w-[32rem]">
              <HandleDepartmentModal
                setIshandleDepartment={setIshandleDepartment}
                users={users}
                departmentId={departmentId}
                setDepartmentId={setDepartmentId}
                fetchAllDepartments={fetchAllDepartments}
                getAllTasks={getAllTasks}
              />
            </div>
          </div>
        )}
        {/* -----------------template Details----------- */}
        {showDescription && (
          <div className="fixed top-0 left-0 z-[999] w-full h-full py-4 px-4 bg-gray-300/70 flex items-center justify-center">
            <div className="flex flex-col gap-2 bg-white rounded-md shadow-md w-[65%] h-[85%]    ">
              <div className="flex items-center justify-between px-4 pt-2">
                <h1 className="text-[20px] font-semibold text-black">
                  Task Detail
                </h1>
                <span
                  className=" cursor-pointer"
                  onClick={() => {
                    setCopyDescription("");
                    setShowDescription(false);
                  }}
                >
                  <IoClose className="h-6 w-6 " />
                </span>
              </div>
              <hr className="h-[1px] w-full bg-gray-400 " />
              {isFetching ? (
                <div className="w-full h-full flex flex-col items-center justify-center gap-3">
                  <div className="w-10 h-10 border-4 border-gray-300 border-t-orange-600 rounded-full animate-spin"></div>
                  <p className="text-sm text-gray-600">Loading...</p>
                </div>
              ) : (
                <div className="px-4 w-full">
                  <div
                    className="py-4 px-4 w-full max-h-[80vh] text-[14px] overflow-y-auto cursor-pointer"
                    dangerouslySetInnerHTML={{ __html: copyDescription }}
                  />
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </>
  );
}
