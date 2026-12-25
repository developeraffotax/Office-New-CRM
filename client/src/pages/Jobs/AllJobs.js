import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { style } from "../../utlis/CommonStyle";
import NewJobModal from "../../components/Modals/NewJobModal";

import "ag-grid-community/styles/ag-grid.css";
import "ag-grid-community/styles/ag-theme-alpine.css";
import axios from "axios";
import {
  MaterialReactTable,
  useMaterialReactTable,
} from "material-react-table";
import { format, formatISO } from "date-fns";

import toast from "react-hot-toast";

import { TbCheck, TbChecklist, TbListDetails, TbLoader2 } from "react-icons/tb";
import { IoClose } from "react-icons/io5";
import JobDetail from "./JobDetail";
import { IoBriefcaseOutline } from "react-icons/io5";

import JobCommentModal from "./JobCommentModal";

import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";

import { Box, Button, LinearProgress } from "@mui/material";
import { MdOutlineModeEdit } from "react-icons/md";
import { mkConfig, generateCsv, download } from "export-to-csv";
import { IoMdDownload } from "react-icons/io";
import { GoEye } from "react-icons/go";
import { GoEyeClosed } from "react-icons/go";
import { DragDropContext, Droppable, Draggable } from "react-beautiful-dnd";

import CompletedJobs from "./CompletedJobs";

import { GrUpdate } from "react-icons/gr";
import AddLabel from "../../components/Modals/AddLabel";

import AddDataLabel from "../../components/Modals/AddDataLabel";
import InactiveClients from "./InactiveClients";
import Swal from "sweetalert2";
import HandleQualityModal from "../../components/Modals/HandleQualityModal";

import { BsPersonCheckFill } from "react-icons/bs";
import QuickAccess from "../../utlis/QuickAccess";

 

import { useDispatch, useSelector } from "react-redux";

import { setFilterId, setSearchValue } from "../../redux/slices/authSlice";
import { useSocket } from "../../context/socketProvider";
import { getJobsColumns } from "./table/columns";
import OverviewForPages from "../../utlis/overview/OverviewForPages";
import { isAdmin } from "../../utlis/isAdmin";
import { SubtaskListManager } from "./SubtaskListManager";
import OutsideFilter from "./utils/OutsideFilter";
 
import { openModal } from "../../redux/slices/globalModalSlice";
import { COLUMN_LABELS, columnData, departments, statusInit } from "./constants";
import { buildFilters } from "./utils/utils";

import JobHeaderActions from "./JobHeaderActions";
import OwnerLeadUsersModal from "./OwnerLeadUsersModal";
import { roleUserNames, useOwnerLeadUsers } from "./useOwnerLeadUsers";
import { useSavedFilters } from "../../components/SavedFilters/useSavedFilters";
import SavedFiltersPanel from "../../components/SavedFilters/SavedFiltersPanel";
import { CiFilter } from "react-icons/ci";
import SendEmailModal from "../../components/Tickets/SendEmailModal";
import { isTeamLead } from "../../utlis/checkPermission";
import { LEADS_SOURCES } from "../../constants/constants";
import SelectedUsersNew from "../../components/SelectedUsersNew";
import { usePersistedUsersNew } from "../../hooks/usePersistedUsersNew";
import AnchoredPopover from "../../components/AnchoredPopover";
import { getSavedColumnOrder, usePersistedColumnOrder } from "../../hooks/usePersistedColumnOrder";
import { columnOrderingOptions, headCellHoverSx } from "../../utlis/columnOrdering";
import DraggableDepartmentTabs from "./DraggableDepartmentTabs";
import JobsChartBtn from "./JobsChartBtn";
import { JobWorkflowDrawer, MyStepsDrawer, WorkflowTemplatesOverlay } from "../../components/workflow/WorkflowOverlays";

// CSV Configuration
const csvConfig = mkConfig({
  filename: "full_table_data",
  fieldSeparator: ",",
  quoteStrings: '"',
  decimalSeparator: ".",
  showLabels: true,
  showTitle: true,
  title: "Exported Jobs Table Data",
  useTextFile: false,
  useBom: true,
  useKeysAsHeaders: true,
});


const COLUMN_ORDER_KEY = "jobs:column_order";
const PAGE_SIZE_KEY = "jobs:page_size";
const PAGE_SIZE_OPTIONS = [10, 20, 25, 50, 100];
const DEFAULT_PAGE_SIZE = 20;

const getSavedPageSize = () => {
  try {
    const saved = Number(localStorage.getItem(PAGE_SIZE_KEY));
    return PAGE_SIZE_OPTIONS.includes(saved) ? saved : DEFAULT_PAGE_SIZE;
  } catch {
    return DEFAULT_PAGE_SIZE;
  }
};

export default function AllJobs() {
  const dispatch = useDispatch();
  const auth = useSelector((state) => state.auth.auth);
  const filterId = useSelector((state) => state.auth.filterId);
  const searchValue = useSelector((state) => state.auth.searchValue);
  const jid = useSelector((state) => state.auth.jid);
  const anyTimerRunning = useSelector((state) => state.auth.anyTimerRunning);

  const [isOpen, setIsOpen] = useState(false);

  const [active, setActive] = useState("All");
  const [loading, setLoading] = useState(false);
  const [users, setUsers] = useState([]);
  const [usersData, setUsersData] = useState([]);
  const [tableData, setTableData] = useState([]);
  const [play, setPlay] = useState(false);
  const [filterData, setFilterData] = useState([]);
  const [activeBtn, setActiveBtn] = useState("");
  const [showJobHolder, setShowJobHolder] = useState(false);
  const [showDue, setShowDue] = useState(false);
  const [showDetail, setShowDetail] = useState(false);
  const [clientId, setClientId] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [isComment, setIsComment] = useState(false);
    const [commentAnchorEl, setCommentAnchorEl] = useState(null);

    const [workflowJob, setWorkflowJob] = useState(null);
const [showMySteps, setShowMySteps] = useState(false);
const [showWorkflowTemplates, setShowWorkflowTemplates] = useState(false);
const [detailTab, setDetailTab] = useState("subtasks");


  
  const closeComment = () => {
    setIsComment(false);
    setCommentAnchorEl(null);
  };
  const [jobId, setJobId] = useState("");
  const [isShow, setIsShow] = useState(false);
  const [note, setNote] = useState("");

  const [isSubmitting, setIsSubmitting] = useState(false);

  // const [active1, setActive1] = useState("");
  // const [active2, setActive2] = useState("");

  const timerRef = useRef();
  const [showStatus, setShowStatus] = useState(false);
  const location = useLocation();
  const [showCompleted, setShowCompleted] = useState(false);
  const [totalHours, setTotalHours] = useState("0");
  const [fLoading, setFLoading] = useState(false);
  const commentStatusRef = useRef(null);
  const [showlabel, setShowlabel] = useState(false);
  const [labelData, setLabelData] = useState([]);
  const [showDataLable, setShowDataLable] = useState(false);
  const [showSubtaskList, setShowSubtaskList] = useState(false);
  const [showOwnerLeadUsers, setShowOwnerLeadUsers] = useState(false);
  const [dataLable, setDataLabel] = useState([]);
  const [totalFee, setTotalFee] = useState(0);
  const [totalClientPaidFee, setTotalClientPaidFee] = useState(0);
  const [activity, setActivity] = useState("Chargeable");
  const [isNonChargeable, setIsNonChargeable] = useState(false);
  const [access, setAccess] = useState([]);
  const [rowSelection, setRowSelection] = useState({});
  // -------Update Multiple------>
  const [showEdit, setShowEdit] = useState(false);
  const [jobHolder, setJobHolder] = useState("");
  const [lead, setLead] = useState("");
  const [leadUser, setLeadUser] = useState("");
  const [yearEnd, setYearEnd] = useState("");
  const [jobDeadline, setJobDeadline] = useState("");
  const [currentDate, setCurrentDate] = useState("");
  const [jobState, setJobState] = useState("");
  const [label, setLabel] = useState("");
  const [dataLabelId, setDataLabelId] = useState("");
  const [isUpload, setIsUpdate] = useState(false);
  const [source, setSource] = useState("");
  const [clientType, setClientType] = useState("");
  const [fee, setFee] = useState("");
  const [hours, setHours] = useState("");
  const [activeClient, setActiveClient] = useState("");
  const [qualities, setQualities] = useState([]);
  const ctypes = ["Limited", "LLP", "Individual", "Non UK"];
  const [timerId, setTimerId] = useState("");
  const [showInactive, setShowInactive] = useState(false);

  const [showUniqueClients, setShowUniqueClients] = useState(false);
  const [isLoad, setIsLoad] = useState(false);

  //const sources2 = ["FIV", "UPW", "PPH", "Website", "Direct", "Partner"];
  const sources = useMemo(() => {
    return [...LEADS_SOURCES];
  }, []);

  const [showNewTicketModal, setShowNewTicketModal] = useState(false);

  const [clientCompanyName, setClientCompanyName] = useState("");
  const [clientCompanyId, setClientCompanyId] = useState("");

  //  const { selectedUsers, setSelectedUsers, toggleUser, resetUsers, } = usePersistedUsersNew("jobs:selected_users", users);

  const { selectedUsers, setSelectedUsers, toggleUser, resetUsers } =
    usePersistedUsersNew({
      storage_key: "jobs:selected_users",
      users: usersData,
      current_user: auth?.user,
    });

  const [status, setStatus] = useState("progress");

  const [jobStats, setJobStats] = useState({
    allJobsCount: [],
    departmentJobCounts: [],
    userJobCounts: [],
    jobStatusJobCounts: [],
    dueStatusCounts: [],
  });

  const savedFiltersHook = useSavedFilters("jobs");
  const {
    savedFilters,
    fetchSavedFilters,
    saveFilter,
    loadingSaved,
    deleteFilter,
  } = savedFiltersHook;

  const [showSavedFilters, setShowSavedFilters] = useState(false);
  const [activeFilter, setActiveFilter] = useState(null);

  const getuserJobCounts = (userName) => {
    return jobStats?.userJobCounts?.find((u) => u._id === userName)?.count || 0;
  };

  const getdepartmentJobCounts = (departmentName) => {
    if (departmentName === "All") return jobStats?.allJobsCount[0]?.count || 0;
    return (
      jobStats?.departmentJobCounts?.find((u) => u._id === departmentName)
        ?.count || 0
    );
  };

  const getjobStatusJobCounts = (jobStatus) => {
    return (
      jobStats?.jobStatusJobCounts?.find((u) => u._id === jobStatus)?.count || 0
    );
  };

  const getdueStatusCounts = (dueStatus) => {
    return (
      jobStats?.dueStatusCounts?.find((u) => u._id === dueStatus)?.count || 0
    );
  };

  const boxRef = useRef(null);
  const fetchRef = useRef(null);

  const [showcolumn, setShowColumn] = useState(false);
  const [showQuickList, setShowQuickList] = useState(false);
  const [qualityData, setQualityData] = useState([]);

  // const [columnVisibility, setColumnVisibility] = useState(() => {
  //   const savedVisibility = JSON.parse(
  //     localStorage.getItem("columnVisibility"),
  //   );
  //   return (
  //     savedVisibility ||
  //     columnData.reduce((acc, col) => {
  //       acc[col] = true;
  //       return acc;
  //     }, {})
  //   );
  // });

  const [columnVisibility, setColumnVisibility] = useState(() => {
  const saved = JSON.parse(localStorage.getItem("columnVisibility") || "null");
  return (
    saved ||
    columnData.reduce((acc, col) => {
      acc[col] = true;
      return acc;
    }, {})
  );
});

  const toggleColumnVisibility = (column) => {
    const updatedVisibility = {
      ...columnVisibility,
      [column]: !columnVisibility[column],
    };
    setColumnVisibility(updatedVisibility);
    localStorage.setItem("columnVisibility", JSON.stringify(updatedVisibility));
  };

  const isFirstRender = useRef(true);

  const [searchParams, setSearchParams] = useSearchParams();
  const comment_taskId = searchParams.get("comment_taskId");
  const show_completed = searchParams.get("completed");
  const navigate = useNavigate();

  // Pagination
  const [pagination, setPagination] = useState({
    pageIndex: 0,
    pageSize: getSavedPageSize(),
  });




  // After columnVisibility state

const STATUS_VISIBILITY_KEY = "jobs:status_visibility";

const [statusVisibility, setStatusVisibility] = useState(() => {
  try {
    const saved = JSON.parse(localStorage.getItem(STATUS_VISIBILITY_KEY));
    if (saved && typeof saved === "object") {
      // ensure every current statusInit key exists
      return statusInit.reduce((acc, stat) => {
        acc[stat] = saved[stat] !== false; // default true if missing
        return acc;
      }, {});
    }
  } catch {}
  // default: all visible
  return statusInit.reduce((acc, stat) => {
    acc[stat] = true;
    return acc;
  }, {});
});

const toggleStatusVisibility = (stat) => {
  const updated = {
    ...statusVisibility,
    [stat]: !statusVisibility[stat],
  };
  setStatusVisibility(updated);
  localStorage.setItem(STATUS_VISIBILITY_KEY, JSON.stringify(updated));
};










  // Persist whenever the user changes rows-per-page
useEffect(() => {
  try {
    localStorage.setItem(PAGE_SIZE_KEY, String(pagination.pageSize));
  } catch {}
}, [pagination.pageSize]);

  // Sorting
  const [sorting, setSorting] = useState([]);

  // Column Filters
  const [columnFilters, setColumnFilters] = useState(() => {
    const userName = auth?.user?.name;

    const filters = [];

    if (comment_taskId) {
      filters.push({ id: "_id", value: comment_taskId });

      return filters;
    }

    filters.push({ id: "Job_Status", value: "Progress" });

    // Add Assign filter only if NOT admin
    if (!isAdmin(auth)) {
      filters.push({
        id: "Assign",
        value: userName, // filter by logged-in user
      });
    }

    return filters;
  });

  // Total rows
  const [rowCount, setRowCount] = useState(0);

  const dueStatusFilter = useMemo(() => {
    const colFilter = columnFilters.find((f) => f.id === "Status");

    return colFilter?.value || null;
  }, [columnFilters]);

  const departmentFilter = useMemo(() => {
    const colFilter = columnFilters.find((f) => f.id === "Department");

    return colFilter?.value || null;
  }, [columnFilters]);

  const assignedJobholderFilter = useMemo(() => {
    const colFilter = columnFilters.find((f) => f.id === "Assign");

    return colFilter?.value || null;
  }, [columnFilters]);

  const jobStatusFilter = useMemo(() => {
    const colFilter = columnFilters.find((f) => f.id === "Job_Status");

    return colFilter?.value || null;
  }, [columnFilters]);

  const socket = useSocket();

  useEffect(() => {
    if (!socket) return;

    const handleJobUpdate = () => {
      fetchRef.current?.(); // ✅ uses latest filters
    };

    socket.on("job_updated", handleJobUpdate);

    return () => {
      socket.off("job_updated", handleJobUpdate);
    };
  }, [socket]);

  // Extract the current path
  const currentPath = location.pathname;

  const [isMoving, setIsMoving] = useState(false);

  // Move to Job Handler
  const moveJobToLead = async (client) => {
    // Get today's date
    const today = new Date();

    // Format the new date to ISO format (including the time and timezone)
    const followUpDate = formatISO(today);

    try {
      setIsMoving(true);
      const { data } = await axios.post(
        `${process.env.REACT_APP_API_URL}/api/v1/leads/create/lead`,
        {
          companyName: client.companyName,
          clientName: client.clientName,
          jobHolder: client.job?.jobHolder,
          department: client.job?.jobName,
          source: client.source || "",
          brand: "Affotax",
          lead_Source: "CRM",
          followUpDate: followUpDate,
          JobDate: client.job.workDeadline, // it is actually a job date
          Note: "",
          stage: "",
          value: "",
          number: "",

          yearEnd: client.job.yearEnd,
          jobDeadline: client.job.jobDeadline,
        },
      );

      if (data) {
        toast.success("Job Moved to Lead Successfully!💚");

        const result = await axios.post(
          `${process.env.REACT_APP_API_URL}/api/v1/client/jobActivity/${client._id}`,
          { activityText: "moved this job to Leads!" },
        );

        // Options for formatting
        const options = {
          year: "numeric",
          month: "long",
          day: "numeric",
          hour: "numeric",
          minute: "2-digit",
          second: "2-digit",
          hour12: true,
        };
        const date = new Date();
        const formattedDate = date.toLocaleString("en-US", options);

        const result2 = await axios.post(
          `${process.env.REACT_APP_API_URL}/api/v1/activies/create`,
          {
            activityText: "moved this job to Leads!",
            entity: "Jobs",
            details: `Job Details:
          - Company Name: ${client.companyName}
          - Job Client: ${client.clientName || "No client provided"}
          - Created At: ${formattedDate}`,
          },
        );
      }
    } catch (error) {
      console.log(error);
      toast.error(error?.response?.data?.message);
    } finally {
      setIsMoving(false);
    }
  };

  // Get Auth Access
  useEffect(() => {
    if (auth.user) {
      const filterAccess = auth.user.role.access
        .filter((role) => role.permission === "Jobs")
        .flatMap((jobRole) => jobRole.subRoles);

      setAccess(filterAccess);
    }
  }, [auth]);

  // Get Timer ID
  useEffect(() => {
    const timeId = localStorage.getItem("jobId");
    setTimerId(JSON.parse(timeId));
  }, [anyTimerRunning]);

  const getUniqueClients = (clients) => {
    const uniqueClientsMap = new Map();

    clients.forEach((client) => {
      // Use   companyName as a unique identifier
      const key = `${client.companyName.trim().toLowerCase()}`;
      if (!uniqueClientsMap.has(key)) {
        uniqueClientsMap.set(key, client);
      }
    });

    const uniqueClients = Array.from(uniqueClientsMap.values());

    // setTableData(uniqueClients);
    return uniqueClients;
  };

  /**
   * Fetch Jobs with:
   * - Pagination
   * - Sorting
   * - Column Filters
   * - Custom Filters
   */

  const jobsRequestId = useRef(0);

  const allClientJobData = useCallback(async () => {
    // Filters can change while a request is still out (the Owner / Lead
    // filter is added right after the page opens): only the newest answer counts.
    const requestId = ++jobsRequestId.current;

    setLoading(true);

    try {
      // ======================================================
      // BUILD SORT PARAMS
      // ======================================================

      // const sortField =
      //   sorting?.length > 0
      //     ? sorting[0].id
      //     : "currentDate";

      // const sortOrder =
      //   sorting?.length > 0
      //     ? (sorting[0].desc ? "desc" : "asc")
      //     : "desc";

      // ======================================================
      // BUILD COLUMN FILTERS
      // ======================================================

      // console.log("THE COLUMN FILTERS ", columnFilters)
      const filters = buildFilters(columnFilters);

      // ======================================================
      // BUILD FINAL PARAMS
      // ======================================================

      const params = {
        // Pagination
        page: pagination.pageIndex + 1,
        limit: pagination.pageSize,

        status: status,
        // Sorting
        // sortField,
        // sortOrder,

        // Global Search
        search: searchValue || "",
        // searchParams,
        // Custom Filters
        // jobStatus: activeBtn || "",
        // lead: lead || "",
        // jobHolder: jobHolder || "",
        // clientType: clientType || "",
        // partner: filterId || "",

        // Column Filters
        ...filters,
      };

      // ======================================================
      // API CALL
      // ======================================================
      let URL = `${process.env.REACT_APP_API_URL}/api/v1/client/all/client/jobs`;

      if (showUniqueClients) {
        URL = `${process.env.REACT_APP_API_URL}/api/v1/client/all/unique_client/jobs`;
      }

      const { data } = await axios.get(URL, { params });

      if (requestId !== jobsRequestId.current) return;

      // ======================================================
      // HANDLE RESPONSE
      // ======================================================

      if (data?.success) {
        setTableData(data.clients || []);

        setRowCount(data?.pagination?.total || 0);

        setTotalHours(data.summary.totalHours);
        setTotalFee(data.summary.totalFee);
        setTotalClientPaidFee(data.summary.totalClientPaidFee);
      }
    } catch (error) {
      console.log(error);

      if (requestId !== jobsRequestId.current) return;

      toast.error(error?.response?.data?.message || "Error loading jobs");
    } finally {
      if (requestId === jobsRequestId.current) setLoading(false);
    }
  }, [
    // Pagination (SAFE way)
    pagination.pageIndex,
    pagination.pageSize,
    status,
    // Sorting
    // sorting,

    // Column Filters
    columnFilters,

    // Global Search
    searchValue,
    showUniqueClients,
    // Custom Filters
    // activeBtn,
    // lead,
    // jobHolder,
    // clientType,
    // filterId,
  ]);

  const getJobsStats = useCallback(async () => {
    try {
      // ======================================================
      // BUILD COLUMN FILTERS
      // ======================================================

      const filters = buildFilters(columnFilters);

      // ======================================================
      // BUILD FINAL PARAMS
      // ======================================================

      const params = {
        status,
        jobHolder: filters?.jobHolder,
        // ...filters,
      };

      if (filters?.jobName) {
        params.jobName = filters.jobName;
      }

      // ======================================================
      // API CALL
      // ======================================================

      let URL = `${process.env.REACT_APP_API_URL}/api/v1/client/all/client/jobs/stats`;

      if (showUniqueClients) {
        URL = `${process.env.REACT_APP_API_URL}/api/v1/client/all/unique_client/jobs/stats`;
      }

      const { data } = await axios.get(URL, { params });

      // ======================================================
      // HANDLE RESPONSE
      // ======================================================

      if (data?.success) {
        setJobStats(data.data); // ✅ IMPORTANT FIX
      }
    } catch (error) {
      console.log(error);

      // toast.error(
      //   error?.response?.data?.message ||
      //   "Error loading jobs"
      // );
    } finally {
      // setLoading(false);
    }
  }, [status, showUniqueClients, columnFilters]);

  useEffect(() => {
    getJobsStats();
  }, [getJobsStats]);

  useEffect(() => {
    allClientJobData();
  }, [allClientJobData]);

  useEffect(() => {
    fetchRef.current = allClientJobData;
  }, [allClientJobData]);

  // -----------Get Client without Showing Loading-------->
  // const allClientData = async () => {
  //   setIsLoad(true);
  //   try {
  //     const { data } = await axios.get(
  //       `${process.env.REACT_APP_API_URL}/api/v1/client/all/client/job`
  //     );
  //     if (data) {
  //       if (active !== "All") {
  //         setFilterData((prevData) => {
  //           if (Array.isArray(prevData)) {
  //             return [...prevData, data.clients];
  //           }
  //         });
  //       }
  //       setTableData(data?.clients);
  //     }
  //   } catch (error) {
  //     console.log(error);
  //     toast.error(error?.response?.data?.message || "Error in client Jobs");
  //   } finally {
  //     setIsLoad(false);
  //   }
  // };

  //   Get All Labels
  const getlabel = async () => {
    try {
      const { data } = await axios.get(
        `${process.env.REACT_APP_API_URL}/api/v1/label/get/labels`,
      );
      if (data.success) {
        setLabelData(data.labels);
      }
    } catch (error) {
      console.log(error);
    }
  };

  useEffect(() => {
    getlabel();
  }, []);

  //   Get All Data Labels
  const getDatalable = async () => {
    try {
      const { data } = await axios.get(
        `${process.env.REACT_APP_API_URL}/api/v1/label/data/labels`,
      );
      if (data.success) {
        setDataLabel(data.labels);
      }
    } catch (error) {
      console.log(error);
    }
  };

  useEffect(() => {
    getDatalable();
  }, []);

  // ---------Stop Timer ----------->
  const handleStopTimer = () => {
    if (timerRef.current) {
      timerRef.current.stopTimer();
    }
  };

  // -------------- Department Lenght--------->
  // const getDepartmentCount = (department) => {
  //   if (department === "All") {
  //     return tableData?.length;
  //   }
  //   return tableData.filter((item) => item?.job?.jobName === department)
  //     ?.length;
  // };

  // // -------Due & Overdue count------->
  // const getDueAndOverdueCountByDepartment = (department) => {
  //   const filteredData = tableData.filter(
  //     (item) => item.job.jobName === department || department === "All"
  //   );

  //   const dueCount = filteredData.filter(
  //     (item) => getStatus(item.job.jobDeadline, item.job.yearEnd) === "Due"
  //   ).length;
  //   const overdueCount = filteredData.filter(
  //     (item) => getStatus(item.job.jobDeadline, item.job.yearEnd) === "Overdue"
  //   ).length;
  //   const upcomingCount = filteredData.filter(
  //     (item) => getStatus(item.job.jobDeadline, item.job.yearEnd) === "Upcoming"
  //   ).length;

  //   return { due: dueCount, overdue: overdueCount, upcoming: upcomingCount };
  // };
  // // --------------Status Length---------->
  // const getStatusCount = (status, department) => {
  //   return tableData.filter((item) =>
  //     department === "All"
  //       ? item?.job?.jobStatus === status
  //       : item?.job?.jobStatus === status && item?.job?.jobName === department
  //   )?.length;
  // };
  // // --------------Job_Holder Length---------->

  // const getuserJobCounts = (user, department) => {
  //   return tableData.filter((item) =>
  //     department === "All"
  //       ? item?.job?.jobHolder === user
  //       : item?.job?.jobHolder === user && item?.job?.jobName === department
  //   )?.length;
  // };

  // --------------Filter Data By Department ----------->

  // const filterByDep = (value) => {
  //   const filteredData = tableData.filter(
  //     (item) =>
  //       item.job.jobName === value ||
  //       item.job?.jobStatus === value ||
  //       item.job.jobHolder === value ||
  //       item._id === value
  //   );

  //   // console.log("FilterData", filteredData);

  //   setFilterData([...filteredData]);
  // };

  // useEffect(() => {
  //   if (tableData && filterId) {
  //     filterByDep(filterId);
  //   }
  //   // eslint-disable-next-line
  // }, [tableData, filterId]);

  // Filter by Header Search
  // useEffect(() => {
  //   if (searchValue) {
  //     const filteredData = tableData.filter(
  //       (item) =>
  //         item?.clientName.toLowerCase().includes(searchValue.toLowerCase()) ||
  //         item?.companyName.toLowerCase().includes(searchValue.toLowerCase())
  //     );
  //     setFilterData(filteredData);
  //     // console.log("SearchData:", filteredData);
  //   } else {
  //     setFilterData(tableData);
  //   }
  // }, [searchValue, tableData]);

  // -------------- Filter Data By Department || Status || Jobholder ----------->

  // const filterByDepStat = (value, dep) => {
  //   let filteredData = [];

  //   if (dep === "All") {
  //     filteredData = tableData.filter(
  //       (item) =>
  //         item.job?.jobStatus === value ||
  //         item.job.jobHolder === value ||
  //         getStatus(item.job.jobDeadline, item.job.yearEnd) === value ||
  //         getStatus(item.job.jobDeadline, item.job.yearEnd) === value
  //     );
  //   } else {
  //     filteredData = tableData.filter((item) => {
  //       const jobMatches = item.job.jobName === dep;
  //       const statusMatches = item.job?.jobStatus === value;
  //       const holderMatches = item.job.jobHolder === value;

  //       return (
  //         (holderMatches && jobMatches) ||
  //         (statusMatches && jobMatches) ||
  //         (jobMatches &&
  //           getStatus(item.job.jobDeadline, item.job.yearEnd) === value) ||
  //         (jobMatches &&
  //           getStatus(item.job.jobDeadline, item.job.yearEnd) === value)
  //       );
  //     });
  //   }

  //   setFilterData([...filteredData]);
  // };

  //---------- Get All Users-----------
  const getAllUsers = async () => {
    try {
      const { data } = await axios.get(
        `${process.env.REACT_APP_API_URL}/api/v1/user/get_all/users?module=job`,
      );

      setUsers(
        data?.users
          ?.filter((user) =>
            user?.role?.access?.some((item) =>
              item?.permission?.includes("Jobs"),
            ),
          )
          .map((user) => user.name) || [],
      );
      setUsersData(
        data?.users?.filter((user) =>
          user?.role?.access?.some((item) =>
            item?.permission?.includes("Jobs"),
          ),
        ) || [],
      );
    } catch (error) {
      console.log(error);
    }
  };

  useEffect(() => {
    getAllUsers();

    // eslint-disable-next-line
  }, []);

  // ---------- Owner / Lead users (the lists an admin defines) -----------
  const {
    ownerUsers,
    leadUsers,
    loaded: ownerLeadUsersLoaded,
    saveOwnerLeadUsers,
  } = useOwnerLeadUsers();

  // Names offered in the Owner and Lead dropdowns
  const ownerOptions = useMemo(
    () => roleUserNames(ownerUsers, users),
    [ownerUsers, users],
  );
  const leadOptions = useMemo(
    () => roleUserNames(leadUsers, users),
    [leadUsers, users],
  );

  // When the page opens: a user who is on the Owner and/or Lead list sees
  // their own jobs, filtered on the column(s) their name is listed for.
  const ownerLeadFilterApplied = useRef(false);

  useEffect(() => {
    if (!ownerLeadUsersLoaded || ownerLeadFilterApplied.current) return;
    ownerLeadFilterApplied.current = true;

    // Opened on one job from a comment link: leave that filter alone
    if (comment_taskId) return;

    const myId = String(auth?.user?.id || auth?.user?._id || "");
    const myName = auth?.user?.name;
    const isMe = (user) => String(user._id) === myId || user.name === myName;

    const asOwner = ownerUsers.find(isMe);
    const asLead = leadUsers.find(isMe);
    if (!asOwner && !asLead) return;

    setColumnFilters((prev) => {
      // The default "assigned to me" filter would hide the jobs this user
      // owns or leads while someone else is doing them, so it makes way.
      const next = prev.filter(
        (f) =>
          f.id !== "Owner" &&
          f.id !== "Lead" &&
          !(f.id === "Assign" && f.value === myName),
      );

      if (asOwner) next.push({ id: "Owner", value: asOwner.name });
      if (asLead) next.push({ id: "Lead", value: asLead.name });

      return next;
    });
    setPagination((prev) => ({ ...prev, pageIndex: 0 }));

    // eslint-disable-next-line
  }, [ownerLeadUsersLoaded]);

  // ------------Update Status Confirmtion------------>
  const handleUpdateTicketStatusConfirmation = (rowId, newStatus) => {
    if (newStatus === "Inactive") {
      Swal.fire({
        title: "Are you sure?",
        text: "You won't be able to revert this!",
        icon: "warning",
        showCancelButton: true,
        confirmButtonColor: "#3085d6",
        cancelButtonColor: "#d33",
        confirmButtonText: "Yes, mark as Inactive!",
      }).then((result) => {
        if (result.isConfirmed) {
          handleStatusChange(rowId, newStatus);
          Swal.fire(
            "Inactive!",
            "Client status set to inactive successfully!",
            "success",
          );
        }
      });
    } else {
      handleStatusChange(rowId, newStatus);
    }
  };

  // ---------------Handle Status Change---------->
  const handleStatusChange = async (rowId, newStatus) => {
    if (!rowId) {
      return toast.error("Job id is required!");
    }

    try {
      const { data } = await axios.patch(
        `${process.env.REACT_APP_API_URL}/api/v1/client/update/status/${rowId}`,
        {
          status: newStatus,
        },
      );
      if (data) {
        // setTableData((prevData) =>
        //   prevData?.map((item) =>
        //     item._id === rowId
        //       ? { ...item, job: { ...item.job, jobStatus: newStatus } }
        //       : item
        //   )
        // );

        allClientJobData();

        // if(newStatus === "Inactive") {
        //   allClientJobData()
        //   getJobsStats()

        // }
        toast.success("Job status updated!");
      }
    } catch (error) {
      console.error("Error updating status", error);
    }
  };

  // ---------------Handle Update Fee ---------->
  const updateActiveClient = async (rowId, newValue) => {
    if (!rowId) {
      return toast.error("Job id is required!");
    }
    try {
      const { data } = await axios.patch(
        `${process.env.REACT_APP_API_URL}/api/v1/client/update/activeClient/${rowId}`,
        {
          activeClient: newValue,
        },
      );

      if (data) {
        // if (filterId || active || active1) {
        //   setFilterData((prevData) => {

        //     return  prevData?.map((item) =>
        //       item._id === rowId
        //         ? { ...item, activeClient: newValue }
        //         : item
        //     )
        //   }

        //   );
        // }
        setTableData((prevData) => {
          return prevData?.map((item) =>
            item._id === rowId ? { ...item, activeClient: newValue } : item,
          );
        });
        toast.success(`Client updated to ${newValue}`);
      }
    } catch (error) {
      console.error("Error updating status", error);
    }
  };

  // ---------------Handle Update Fee ---------->
  const handleUpdateFee = async (rowId, fee) => {
    if (!rowId) {
      return toast.error("Job id is required!");
    }
    try {
      const { data } = await axios.patch(
        `${process.env.REACT_APP_API_URL}/api/v1/client/update/fee/${rowId}`,
        {
          fee: fee,
        },
      );

      if (data) {
        // if (filterId || active || active1) {
        //   setFilterData((prevData) => {

        //     return  prevData?.map((item) =>
        //       item._id === rowId
        //         ? { ...item, fee: fee }
        //         : item
        //     )
        //   }

        //   );
        // }
        setTableData((prevData) => {
          return prevData?.map((item) =>
            item._id === rowId ? { ...item, fee: fee } : item,
          );
        });
        toast.success("Job Fee updated!");
      }
    } catch (error) {
      console.error("Error updating status", error);
    }
  };

  // ---------------Handle Update Lead ---------->
  const handleUpdateLead = async (rowId, lead) => {
    if (!rowId) {
      return toast.error("Job id is required!");
    }
    try {
      const { data } = await axios.patch(
        `${process.env.REACT_APP_API_URL}/api/v1/client/update/lead/${rowId}`,
        {
          lead: lead,
        },
      );
      if (data) {
        setTableData((prevData) =>
          prevData?.map((item) =>
            item._id === rowId
              ? { ...item, job: { ...item.job, lead: lead } }
              : item,
          ),
        );
        toast.success("Job Owner updated!");
      }
    } catch (error) {
      console.error("Error updating status", error);
    }
  };

  // ---------------Handle Update Lead User---------->
  const handleUpdateLeadUser = async (rowId, leadUser) => {
    if (!rowId) {
      return toast.error("Job id is required!");
    }
    try {
      const { data } = await axios.patch(
        `${process.env.REACT_APP_API_URL}/api/v1/client/update/leadUser/${rowId}`,
        {
          leadUser: leadUser,
        },
      );
      if (data) {
        setTableData((prevData) =>
          prevData?.map((item) =>
            item._id === rowId
              ? { ...item, job: { ...item.job, leadUser: leadUser } }
              : item,
          ),
        );
        toast.success("Job Lead User updated!");
      }
    } catch (error) {
      console.error("Error updating status", error);
    }
  };

  // ---------------Handle Update Job Holder ---------->
  const handleUpdateJobHolder = async (rowId, jobHolder) => {
    if (!rowId) {
      return toast.error("Job id is required!");
    }
    try {
      const { data } = await axios.patch(
        `${process.env.REACT_APP_API_URL}/api/v1/client/update/jobholder/${rowId}`,
        {
          jobHolder: jobHolder,
        },
      );
      if (data) {
        // if (filterId || active || active1) {
        //   setFilterData((prevData) =>
        //     prevData?.map((item) =>
        //       item._id === rowId
        //         ? { ...item, job: { ...item.job, jobHolder: jobHolder } }
        //         : item
        //     )
        //   );
        // }
        // setTableData((prevData) =>
        //   prevData?.map((item) =>
        //     item._id === rowId
        //       ? { ...item, job: { ...item.job, jobHolder: jobHolder } }
        //       : item
        //   )
        // );

        allClientJobData();
        toast.success("Job holder updated!");
      }
    } catch (error) {
      console.error("Error updating status", error);
    }
  };

  // <-----------Job Status------------->

  const getStatus = (jobDeadline, yearEnd) => {
    const deadline = new Date(jobDeadline);
    const yearEndDate = new Date(yearEnd);
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (deadline.setHours(0, 0, 0, 0) < today.setHours(0, 0, 0, 0)) {
      return "Overdue";
    } else if (
      yearEndDate.setHours(0, 0, 0, 0) <= today.setHours(0, 0, 0, 0) &&
      !(deadline.setHours(0, 0, 0, 0) <= today.setHours(0, 0, 0, 0))
    ) {
      return "Due";
    } else if (deadline.setHours(0, 0, 0, 0) === today.setHours(0, 0, 0, 0)) {
      return "Due";
    } else {
      return "Upcoming";
    }
  };

  // -------------------Open Detail Modal------->
const getSingleJobDetail = (id) => {
  setClientId(id);
  setDetailTab("subtasks");
  setShowDetail(true);
};


// "My steps" opens the job detail straight on the Workflow tab
const openJobWorkflowTab = (id, row) => {
  setShowMySteps(false);
  setCompanyName(row?.companyName || "");
  setClientId(id);
  setDetailTab("workflow");
  setShowDetail(true);
};

  // ---------Handle Delete Job-------------
  const handleDeleteJob = async (id) => {
    const filterData = tableData.filter((item) => item._id !== id);
    setTableData(filterData);

    try {
      const { data } = await axios.delete(
        `${process.env.REACT_APP_API_URL}/api/v1/client/delete/job/${id}`,
      );
      if (data) {
        setShowDetail(false);
        toast.success("Client job deleted successfully!");
      }
    } catch (error) {
      console.log(error);
      toast.error(error?.response?.data?.message);
    }
  };

  // ---------------Handle Update Dates-------->
  const handleUpdateDates = async (jobId, date, type) => {
    try {
      const { data } = await axios.put(
        `${process.env.REACT_APP_API_URL}/api/v1/client/update/dates/${jobId}`,
        type === "yearEnd"
          ? { yearEnd: date }
          : type === "jobDeadline"
          ? { jobDeadline: date }
          : type === "currentDate"
          ? { currentDate: date }
          : { workDeadline: date },
      );
      if (data) {
        const clientJob = data.clientJob;
        // Socket
        // socketId.emit("addJob", {
        //   note: "New Task Added",
        // });
        // if (filterId || active || active1) {
        //   setFilterData((prevData) =>
        //     prevData?.map((item) =>
        //       item._id === jobId ? { ...item, ...clientJob } : item
        //     )
        //   );
        // }
        setTableData((prevData) =>
          prevData?.map((item) =>
            item._id === jobId ? { ...item, ...clientJob } : item,
          ),
        );
        toast.success("Date updated successfully!");
      }
    } catch (error) {
      console.log(error);
      toast.error(error?.response?.data?.message);
    }
  };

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
        `${process.env.REACT_APP_API_URL}/api/v1/client/import/data`,
        formData,
        {
          headers: {
            "Content-Type": "multipart/form-data",
          },
        },
      );
      if (data) {
        allClientJobData();
        toast.success("Job Data imported successfully!");
      }
    } catch (error) {
      console.error("Error importing data:", error);
      toast.error(
        error?.response?.data?.message || "Failed to import job data",
      );
    } finally {
      setFLoading(false);
    }
  };

  // const flattenData = (data) => {
  //   return data.map((row) => ({
  //     clientName: row.clientName || " ",
  //     companyName: row.companyName || "",
  //     jobHolder: row.job?.jobHolder || "",
  //     jobName: row.job?.jobName || "",
  //     totalHours: row.totalHours || "",
  //     currentDate: format(new Date(row.currentDate), "dd-MMM-yyyy") || "",
  //     yearEnd: format(new Date(row.job?.yearEnd), "dd-MMM-yyyy") || "",
  //     jobDeadline: format(new Date(row.job?.jobDeadline), "dd-MMM-yyyy") || "",
  //     workDeadline:
  //       format(new Date(row.job?.workDeadline), "dd-MMM-yyyy") || "",
  //     jobStatus: row.job?.jobStatus || "",
  //     lead: row.job?.lead || "",
  //     label: row.label?.name || "",
  //     partner: row?.partner || "",
  //     data: row.data?.name || "",
  //   }));
  // };














const [isExporting, setIsExporting] = useState(false);

const safeDate = (value) => {
  if (!value) return "";
  const d = new Date(value);
  return isNaN(d) ? "" : format(d, "dd-MMM-yyyy");
};

const flattenData = (data) =>
  data.map((row) => ({
    clientName: row.clientName || "",
    companyName: row.companyName || "",
    jobHolder: row.job?.jobHolder || "",
    jobName: row.job?.jobName || "",
    totalHours: row.totalHours || "",
    currentDate: safeDate(row.currentDate),
    yearEnd: safeDate(row.job?.yearEnd),
    jobDeadline: safeDate(row.job?.jobDeadline),
    workDeadline: safeDate(row.job?.workDeadline),
    jobStatus: row.job?.jobStatus || "",
    lead: row.job?.lead || "",
    label: row.label?.name || "",
    partner: row?.partner || "",
    data: row.data?.name || "",
  }));

const handleExportData = async () => {
  if (isExporting) return;

  try {
    setIsExporting(true);

    // Same filters as the table, but no pagination
    const filters = buildFilters(columnFilters);
    const params = {
      status,
      search: searchValue || "",
      ...filters,
    };

    const URL = showUniqueClients
      ? `${process.env.REACT_APP_API_URL}/api/v1/client/all/unique_client/jobs/export`
      : `${process.env.REACT_APP_API_URL}/api/v1/client/all/client/jobs/export`;

    const { data } = await axios.get(URL, { params });

    if (!data?.success || !data.clients?.length) {
      toast.error("No jobs to export");
      return;
    }

    if (data?.truncated) {
      toast("Export limited to the first 50,000 rows. Narrow your filters for the rest.", { icon: "⚠️" });
    }

    const csv = generateCsv(csvConfig)(flattenData(data.clients));
    download(csvConfig)(csv);
    toast.success(`Exported ${data.clients.length} jobs`);
  } catch (error) {
    console.log(error);
    toast.error(error?.response?.data?.message || "Export failed");
  } finally {
    setIsExporting(false);
  }
};








  // Add label in Jobs
  const addJoblabel = async (id, name, color) => {
    try {
      const { data } = await axios.put(
        `${process.env.REACT_APP_API_URL}/api/v1/client/add/job/labe/${id}`,
        { name, color },
      );
      if (data) {
        const clientJob = data.job;
        // if (filterId || active || active1) {
        //   setFilterData((prevData) =>
        //     prevData?.map((item) =>
        //       item._id === id ? { ...item, ...clientJob } : item
        //     )
        //   );
        // }
        setTableData((prevData) =>
          prevData?.map((item) =>
            item._id === id ? { ...item, ...clientJob } : item,
          ),
        );

        if (name) {
          toast.success("label added!");
        } else {
          toast.success("label updated!");
        }

        // Socket
        // socketId.emit("addJob", {
        //   note: "New Task Added",
        // });
      }
    } catch (error) {
      console.log(error);
      toast.error("Error while add label");
    }
  };

  // Add Data
  const addDatalabel1 = async (id, labelId) => {
    try {
      const { data } = await axios.put(
        `${process.env.REACT_APP_API_URL}/api/v1/client/add/job/data/${id}`,
        { labelId },
      );
      if (data) {
        const clientJob = data.job;

        // if (filterId || active || active1) {
        //   setFilterData((prevData) =>
        //     prevData?.map((item) =>
        //       item._id === clientJob._id ? { ...item, ...clientJob } : item
        //     )
        //   );
        // }

        setTableData((prevData) =>
          prevData?.map((item) =>
            item._id === clientJob._id ? { ...item, ...clientJob } : item,
          ),
        );

        toast.success("Data label Updated!");

        // Socket
        // socketId.emit("addJob", {
        //   note: "New Task Added",
        // });
      }
    } catch (error) {
      console.log(error);
      toast.error("Error while add label");
    }
  };

  const createComplaint = (data) => {
    dispatch(
      openModal({
        modal: "complaint",
        data: data,
      }),
    );
  };

  const handleUpdateClientStatus = (id) => {
    Swal.fire({
      title: "Are you sure?",
      text: "You want to undo this job!",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#3085d6",
      cancelButtonColor: "#d33",
      confirmButtonText: "Yes, update it!",
    }).then((result) => {
      if (result.isConfirmed) {
        updateClientStatus(id);
        Swal.fire("Updated!", "Your job status successfully!.", "success");
      }
    });
  };
  const updateClientStatus = async (id) => {
    try {
      const { data } = await axios.put(
        `${process.env.REACT_APP_API_URL}/api/v1/client/update/client/status/${id}`,
      );
      if (data) {
        allClientJobData();
        toast.success("Status updated!");
      }
    } catch (error) {
      console.log(error);
      toast.error(error?.response?.data?.message || "Error in client Jobs");
    }
  };

  const handleUpdateUser = async (jobId, userRoles = {}) => {
    if (!jobId) {
      toast.error("Invalid job context.");
      return false;
    }

    const payload = {};

    if (userRoles.prepared) {
      payload.prepared = userRoles.prepared;
    }
    if (userRoles.review) {
      payload.review = userRoles.review;
    }
    if (userRoles.filed) {
      payload.filed = userRoles.filed;
    }

    try {
      const { data } = await axios.put(
        `${process.env.REACT_APP_API_URL}/api/v1/client/job/users/${jobId}`,
        payload,
      );

      if (data) {
        toast.success("Job updated successfully.");
        allClientJobData();
        return true;
      }

      return false;
    } catch (error) {
      console.error("[JobService.handleUpdateUser] Error:", error);

      const errorMessage =
        error?.response?.data?.message ||
        error?.message ||
        "Failed to update job assignments.";

      toast.error(errorMessage);
      return false;
    }
  };

  // ----------------------------
  // 🔑 Authentication Context
  // ----------------------------
  const authCtx = useMemo(() => {
    return {
      auth,
      users,
      usersData,
      ownerOptions,
      leadOptions,
      access,
    };
  }, [auth, users, usersData, ownerOptions, leadOptions, access]);

  // ----------------------------
  // 💬 Comment Context
  // ----------------------------
  const commentCtx = useMemo(() => {
    return {
      jobId,
      isComment,
      comment_taskId,
      setJobId,
      setIsComment,
      setCommentAnchorEl
    };
  }, [jobId, isComment, comment_taskId]);

  // ----------------------------
  // 📂 Job Context
  // ----------------------------
  const jobCtx = useMemo(() => {
    return {
      totalFee,
      totalHours,
      dataLable,
      labelData,
      totalClientPaidFee,
      showUniqueClients,

      addJoblabel,
      setCompanyName,
      addDatalabel1,
      getSingleJobDetail,
      handleUpdateFee,
      updateActiveClient,
      handleUpdateDates,
      setClientCompanyName,
      setClientCompanyId,
      setShowNewTicketModal,
      moveJobToLead,
      handleUpdateLead,
      handleUpdateLeadUser,
      handleUpdateTicketStatusConfirmation,
      handleUpdateJobHolder,
      createComplaint,
      setTableData,
      handleUpdateClientStatus,
      handleUpdateUser,
      setColumnFilters,

      setWorkflowJob,

      columnFilters,
      searchValue,
      status,
    };
  }, [
    totalFee,
    totalHours,
    dataLable,
    labelData,
    totalClientPaidFee,
    showUniqueClients,
    columnFilters,
    searchValue,
    status,
    pagination.pageIndex,
  pagination.pageSize,
  ]);

  // ----------------------------
  // ⏱️ Timer Context
  // ----------------------------
  const timerCtx = useMemo(() => {
    return {
      timerRef,
      timerId,
      jid,
      play,
      setPlay,
      setIsShow,
      note,
      currentPath,
      setNote,
      activity,
      setActivity,

      setIsNonChargeable,
      setIsSubmitting,
    };
  }, [timerRef, timerId, jid, play, note, currentPath, activity]);

  // ----------------------------
  // 🌐 Global Context (Merged)
  // ----------------------------
  const ctx = useMemo(() => {
    return {
      ...authCtx,
      ...commentCtx,
      ...jobCtx,
      ...timerCtx,
    };
  }, [authCtx, commentCtx, jobCtx, timerCtx]);

  const columns = useMemo(() => {
    const allColumns = getJobsColumns(ctx);

    return allColumns.filter(
      (col) => columnVisibility[col.id] || col.accessorKey === "_id",
    );
  }, [ctx, columnVisibility]);

  // Clear table Filter
  const handleClearFilters = () => {
    table.setColumnFilters([]);
    table.setGlobalFilter("");
    setActiveFilter(null);

    if (comment_taskId) {
      searchParams.delete("comment_taskId");
      setSearchParams(searchParams, { replace: true });
    }
  };

  const table = useMaterialReactTable({
    columns,
    data: tableData,
    getRowId: (row) => row._id,

    manualPagination: true,
    manualFiltering: true,
    // manualSorting: true,
     muiPaginationProps: {
    rowsPerPageOptions: PAGE_SIZE_OPTIONS,
  },

    // Total rows from backend
    rowCount: rowCount,
    enablePagination: true,
    onPaginationChange: setPagination,
    autoResetPageIndex: false,

    enableFilterMatchHighlighting: false,
    enableColumnFilters: false,

    enableStickyHeader: true,
    enableStickyFooter: true,
    columnFilterDisplayMode: "popover",
    muiTableContainerProps: { sx: { maxHeight: "78vh" } },
    enableColumnActions: false,
    enableSorting: false,
    enableGlobalFilter: true,
    enableRowNumbers: true,
    enableColumnResizing: true,
    enableTopToolbar: true,
    enableBottomToolbar: true,
    enableRowSelection: true,
    enableTableHead: true,

    onRowSelectionChange: setRowSelection,

    onColumnFiltersChange: setColumnFilters,

    initialState: {
      columnVisibility: {
        _id: false,
      },
       columnOrder: getSavedColumnOrder(COLUMN_ORDER_KEY),   // 👈 restore saved order
       pagination: { pageIndex: 0, pageSize: getSavedPageSize() }, // 👈 add
    },


    ...columnOrderingOptions,

    state: {
      rowSelection,
      pagination,
      sorting,
      columnFilters,
      // globalFilter: searchValue,
      // isLoading: loading,
      showProgressBars: false,
      showSkeletons: false,
      showLoadingOverlay: false,

      density: "compact",
    },

    renderTopToolbar: () => (
      <div style={{ width: "100%" }}>
        {loading && (
          <LinearProgress
            sx={{
              width: "100%",
              height: "3px",
              position: "absolute",
              top: 0,
              left: 0,
              zIndex: 99,

              backgroundColor: "rgba(0, 0, 0, 0.05)", // Barely visible track
              "& .MuiLinearProgress-bar": {
                backgroundColor:
                  status === "progress"
                    ? "#3b82f6"
                    : status === "completed"
                    ? "#22c55e"
                    : "#ef4444", // Branded Blue
                boxShadow: "0 0 4px #007FFF", // Adds depth to a thin line
              },
            }}
          />
        )}
      </div>
    ),

    // #3b82f6
    //
    //  #ef4444

    muiTableHeadCellProps: {
      style: {
        fontWeight: "600",
        fontSize: "14px",
        backgroundColor: "#E5E7EB",
        color: "#000",
        padding: ".7rem 0.3rem",
      },
      sx: headCellHoverSx,
    },

    muiTableBodyCellProps: {
      sx: {
        border: "none",
        borderBottom: "1px solid rgba(203, 201, 201, 0.5)",
        borderRight: "1px solid rgba(203, 201, 201, 0.5)",
      },
    },

    muiTableProps: {
      sx: {
        "& .MuiTableHead-root": {
          backgroundColor: "#f0f0f0",
        },

        border: "1px solid rgba(203, 201, 201, 0.5)",

        tableLayout: "auto",
        fontSize: "13px",
        // border: "1px solid rgba(81, 81, 81, .5)",
        caption: {
          captionSide: "top",
        },
      },
    },

    renderTopToolbarCustomActions: ({ table }) => {
      const handleClearFilters = () => {
        table.setColumnFilters([]);
        table.setGlobalFilter("");
      };

      return (
        <Box
          sx={{
            display: "flex",
            gap: "7px",
            padding: "2px",
            flexWrap: "wrap",
          }}
        >
          <Button
            onClick={handleExportData}
            // startIcon={<FileDownloadIcon />}
            className="w-[2rem] rounded-full"
          >
            <IoMdDownload className="h-5 w-5 text-gray-700" />
          </Button>
          <Button
            onClick={handleClearFilters}
            // startIcon={<ClearIcon />}
            className="w-[2rem] rounded-full"
          >
            <IoClose className="h-5 w-5 text-gray-700" />
          </Button>
        </Box>
      );
    },
  });




    const { resetColumnOrder } = usePersistedColumnOrder(table, COLUMN_ORDER_KEY);

  // -------Update Bulk Jobs------------->

  const updateBulkJob = async (e) => {
    e.preventDefault();
    setIsUpdate(true);

    const filteredTasks = qualityData.filter(
      (item) => item.type === qualities.label,
    );

    // Map to extract labels
    const qualityLabels = filteredTasks.map((item) => item.task);
    // console.log(rowSelection)
    try {
      const { data } = await axios.put(
        `${process.env.REACT_APP_API_URL}/api/v1/client/update/bulk/job`,
        {
          rowSelection: Object.keys(rowSelection).filter(
            (id) => rowSelection[id] === true,
          ),
          jobHolder,
          lead,
          leadUser,
          yearEnd,
          jobDeadline,
          currentDate,
          jobState,
          label,
          dataLabelId,
          source,
          clientType,
          fee,
          totalHours: hours,
          activeClient,
          // qualities: qualityLabels,
        },
      );

      if (data) {
        allClientJobData();
        getJobsStats();
        setIsUpdate(false);
        setShowEdit(false);
        setRowSelection({});
        setJobHolder("");
        setLead("");
        setYearEnd("");
        setCurrentDate("");
        setJobDeadline("");
        setJobState("");
        setLabel("");
        setDataLabelId("");
        setSource("");
        setClientType("");
        setFee("");
        setHours("");
        setActiveClient("");
        // setQualities([]);
      }
    } catch (error) {
      setIsUpdate(false);
      console.log(error?.response?.data?.message);
      toast.error("Something went wrong!");
    } finally {
      setIsUpdate(false);
    }
  };

  //   const user_jobs_count_map = useMemo(() => {
  //   return Object.fromEntries(
  //     users.map((user) => [user, getuserJobCounts(user, active)])
  //   );
  // }, [users, active, getuserJobCounts]);

const renderColumnControls = () => (
  <section className="w-[720px] rounded-lg bg-white border border-slate-200 shadow-sm">
    {/* Header */}
    <header className="px-5 py-3 border-b">
      <h3 className="text-sm font-semibold text-slate-800">View settings</h3>
    </header>

    {/* Content */}
    <div className="grid grid-cols-3 divide-x">
      {/* LEFT — Columns */}
      <section className="px-5 py-4">
        <h4 className="mb-3 text-xs font-medium text-slate-500 uppercase tracking-wide">
          Columns
        </h4>

        <ul className="space-y-1 list-decimal">
  {Object.keys(columnVisibility).map((columnId) => (
    <li key={columnId}>
      <label
        className="flex items-center justify-between rounded-md px-2 py-1.5
                   text-sm text-slate-700 cursor-pointer
                   hover:bg-slate-50 transition"
      >
        {/* Friendly label, fall back to the id if missing */}
        <span className="capitalize">
          {COLUMN_LABELS[columnId] ?? columnId}
        </span>

        <input
          type="checkbox"
          checked={columnVisibility[columnId] !== false}
          onChange={() => toggleColumnVisibility(columnId)}
          className="h-4 w-4 accent-orange-600"
        />
      </label>
    </li>
  ))}
</ul>
      </section>

      {/* MIDDLE — Users */}
      <section className="px-5 py-4">
        <h4 className="mb-3 text-xs font-medium text-slate-500 uppercase tracking-wide">
          Users
        </h4>

        <div className="h-full overflow-y-auto space-y-1 pr-1">
          <SelectedUsersNew
            selectedUsers={selectedUsers}
            setSelectedUsers={setSelectedUsers}
            users={usersData}
            current_user={auth?.user}
          />
        </div>
      </section>

      {/* RIGHT — Statuses */}
      <section className="px-5 py-4">
        <h4 className="mb-3 text-xs font-medium text-slate-500 uppercase tracking-wide">
          Statuses
        </h4>

        <ul className="space-y-1">
          {statusInit.map((stat) => (
            <li key={stat} className="capitalize list-none m-0 ">
              <label
                className="flex items-center justify-between rounded-md px-2 py-1.5
                         text-sm text-slate-700 cursor-pointer
                         hover:bg-slate-50 transition"
              >
                <span>{stat}</span>
                <input
                  type="checkbox"
                  checked={statusVisibility[stat] !== false}
                  onChange={() => toggleStatusVisibility(stat)}
                  className="h-4 w-4 accent-orange-600"
                />
              </label>
            </li>
          ))}
        </ul>
      </section>
    </div>
  </section>
);

  // a little function to help us with reordering the result
  const reorder = (list, startIndex, endIndex) => {
    const result = Array.from(list);
    const [removed] = result.splice(startIndex, 1);
    result.splice(endIndex, 0, removed);

    return result;
  };

  //  -----------Handle drag end---------
  const handleUserOnDragEnd = (result) => {
    const items = reorder(
      selectedUsers,
      result.source.index,
      result.destination.index,
    );
    localStorage.setItem("jobs_usernamesOrder", JSON.stringify(items));

    setSelectedUsers(items);
  };

  // Get All Quality Check
  const getQuickList = async () => {
    try {
      const { data } = await axios.get(
        `${process.env.REACT_APP_API_URL}/api/v1/quicklist/get/all`,
      );
      if (data) {
        setQualityData(data.qualityChecks);
      }
    } catch (error) {
      console.log(error);
    }
  };

  useEffect(() => {
    getQuickList();

    // eslint-disable-next-line
  }, []);
  const groupedData = qualityData?.reduce((acc, item) => {
    if (!acc[item.type]) acc[item.type] = [];
    acc[item.type].push(item);
    return acc;
  }, {});

  const qualityOptions = Object.entries(groupedData).map(([type, items]) => ({
    value: type,
    label: type,
  }));

  const dotColors = {
    progress: "bg-blue-500",
    completed: "bg-green-500",
    inactive: "bg-red-500",

    due: " bg-green-500",
    overdue: "  bg-red-500",
    upcoming: " bg-gray-500",
  };

  const textColors = {
    due: "text-green-500 ",
    overdue: "text-red-500",
    upcoming: "text-gray-500",
  };

  const setColumnFromOutsideTable = (colKey, filterVal) => {
    setColumnFilters((prev) => {
      // Remove existing filter for this column
      const filtered = prev.filter((f) => f.id !== colKey);

      // If empty → just remove filter
      if (
        filterVal === undefined ||
        filterVal === null ||
        filterVal === "" ||
        (Array.isArray(filterVal) && filterVal.length === 0)
      ) {
        return filtered;
      }

      // Otherwise add updated filter
      return [
        ...filtered,
        {
          id: colKey,
          value: filterVal,
        },
      ];
    });
  };

  useEffect(() => {
    if (isAdmin(auth) || isTeamLead(auth?.user)) {
      setShowJobHolder(true);
      setActiveBtn("jobHolder");
    }
  }, []);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (boxRef.current && !boxRef.current.contains(event.target)) {
        setShowColumn(false);
      }
    };

    if (showcolumn) {
      document.addEventListener("mousedown", handleClickOutside);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [showcolumn]);

  useEffect(() => {
    // Skip first render
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    if (comment_taskId) {
      // Apply ONLY _id filter
      setColumnFilters([{ id: "_id", value: comment_taskId }]);

      setPagination((prev) => ({
        ...prev,
        pageIndex: 0,
      }));
    }

    // Reset pagination
  }, [comment_taskId]);

  return (
    <>
      <div className="w-full h-[100vh] py-4 px-2 sm:px-4 overflow-y-auto ">
        <div className="flex items-start sm:items-center sm:justify-between flex-col sm:flex-row gap-3 ">
          <div className="flex items-center gap-3">
            <h1 className="text-xl sm:text-2xl font-semibold tracking-wide text-gray-800 relative before:absolute before:left-0 before:-bottom-1.5 before:h-[3px] before:w-10 before:bg-orange-500 before:transition-all before:duration-300 hover:before:w-16">
              {showCompleted && activeBtn === "completed"
                ? "Completed Job's"
                : showInactive && activeBtn === "inactive"
                ? "Inactive Jobs"
                : "Jobs"}
            </h1>

            <span
              className={`p-1 rounded-full hover:shadow-lg transition duration-200 ease-in-out transform hover:scale-105 bg-gradient-to-r from-orange-500 to-yellow-600 cursor-pointer border border-transparent hover:border-blue-400 mb-1 hover:rotate-180 `}
              onClick={() => {
                setActive("All");
                // setActiveBtn("");
                // setShowStatus(false);
                // setShowJobHolder(false);
                // setShowDue(false);
                // setActive1("");
                // setActive2("");
                dispatch(setFilterId(""));
                handleClearFilters();
                dispatch(setSearchValue(""));
              }}
              title="Clear filters"
            >
              <IoClose className="h-6 w-6 text-white" />
            </span>
            <QuickAccess />
            {isAdmin(auth) && (
              <span className=" ">
                {" "}
                <OverviewForPages />{" "}
              </span>
            )}

            <span className="w-[1px] h-8 bg-gray-200 rounded "></span>

            <div className="flex gap-2 w-fit font-google font-medium ">
              {[
                { label: "In-Progress", value: "progress" },
                { label: "Completed", value: "completed" },
                { label: "Inactive", value: "inactive" },
              ].map(({ label, value }) => (
                <button
                  key={value}
                  onClick={() => setStatus(value)}
                  className={`flex items-center gap-[7px] px-[14px] py-[6px] text-[13px] rounded-xl  border cursor-pointer  transition-all duration-200
                      ${
                        status === value
                          ? "border-gray-300 bg-gray-50 text-gray-900"
                          : "border-gray-200 bg-white text-gray-400 hover:text-gray-700"
                      }`}
                >
                  <span
                    className={`w-[7px] h-[7px] rounded-full flex-shrink-0  
                      ${status === value ? dotColors[value] : "bg-gray-300"}`}
                  />

                  {label}
                </button>
              ))}
            </div>

            {<span className="w-[1px] h-8 bg-gray-200 rounded "></span>}

            {
              <div className="flex gap-1 w-fit font-google font-medium ">
                {[
                  { label: "Due", value: "due" },
                  { label: "Overdue", value: "overdue" },
                  { label: "Upcoming", value: "upcoming" },
                ].map(({ label, value }) => {
                  const isActive = dueStatusFilter === value;

                  return (
                    <button
                      key={value}
                      onClick={() => setColumnFromOutsideTable("Status", value)}
                      className={`
                          flex items-center gap-1 px-2 py-1 text-[12px] font-normal rounded-xl cursor-pointer border-none
                          ${
                            isActive
                              ? `${textColors[value]} bg-gray-100`
                              : "text-gray-400 hover:text-gray-600 hover:bg-gray-50"
                          }
                        `}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full transition-all duration-150
                            ${isActive ? dotColors[value] : "bg-transparent"}
                          `}
                      />
                      {label} ({getdueStatusCounts(value)})
                    </button>
                  );
                })}
              </div>
            }

            {<span className="w-[1px] h-8 bg-gray-200 rounded "></span>}

            <div className="flex items-center gap-0 font-google">
              {/* Filter Button */}
              <div className="relative z-[50]">
                <button
                  title="Saved Filters"
                  onClick={() => setShowSavedFilters(!showSavedFilters)}
                  className={`flex items-center justify-center w-8 h-8 rounded-lg border transition-colors duration-150
        ${
          showSavedFilters
            ? "bg-slate-100 border-slate-300 text-slate-700"
            : "bg-white border-slate-200 text-slate-400 hover:bg-slate-50 hover:text-slate-600 hover:border-slate-300"
        }`}
                >
                  <CiFilter className="h-[18px] w-[18px]" />
                </button>

                {showSavedFilters && (
                  <div className="absolute top-full left-0 mt-1">
                    <SavedFiltersPanel
                      page="jobs"
                      columnFilters={columnFilters}
                      onLoad={(filters, savedFilter) => {
                        setColumnFilters(filters);
                        setActiveFilter(savedFilter);
                        setPagination((prev) => ({ ...prev, pageIndex: 0 }));
                        setShowSavedFilters(false);
                      }}
                      setShowSavedFilters={setShowSavedFilters}
                      activeFilter={activeFilter}
                      savedFiltersHook={savedFiltersHook}
                    />
                  </div>
                )}
              </div>

              {/* Divider — only when pills exist */}
              {savedFilters.length > 0 && (
                <div className="w-px h-4 bg-slate-200 mx-2 flex-shrink-0" />
              )}

              {/* Quick-apply pills */}
              <div className="flex items-center gap-1.5 flex-wrap">
                {savedFilters.map((f) => {
                  const isActive = activeFilter?._id === f._id;
                  return (
                    <button
                      key={f._id}
                      onClick={() => {
                        if (isActive) {
                          handleClearFilters();
                        } else {
                          setColumnFilters(f.filters);
                          setActiveFilter(f);
                          setPagination((prev) => ({ ...prev, pageIndex: 0 }));
                        }
                      }}
                      className={`flex items-center gap-1.5 px-2.5 h-[26px] rounded-md border text-[11px] font-medium tracking-wide transition-all duration-150
            ${
              isActive
                ? "bg-orange-50 border-orange-200 text-orange-600"
                : "bg-white border-slate-200 text-slate-500 hover:border-slate-300 hover:text-slate-700 hover:bg-slate-50"
            }`}
                    >
                      {isActive && (
                        <span className="w-1.5 h-1.5 rounded-full bg-orange-400 flex-shrink-0" />
                      )}
                      {f.name}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-4">
           {/* <button type="button" title="My workflow steps" aria-label="My workflow steps"
  onClick={() => setShowMySteps(true)}
  className="p-1 rounded-md hover:shadow-md cursor-pointer border">
  <TbChecklist className="h-6 w-6" />
</button> */}

{/* 
{isAdmin(auth) && (
  <Link
    to="/jobs/manage-workflow"
    title="Workflow templates"
    aria-label="Workflow templates"
    className="p-1 rounded-md hover:shadow-md cursor-pointer border inline-flex"
  >
    <TbListDetails className="h-6 w-6" />
  </Link>
)} */}
{isAdmin(auth) && <JobsChartBtn />}


            <JobHeaderActions
              auth={auth}
              style={style}
              // Data Actions
              importJobData={importJobData}
              fLoading={fLoading}
              handleExportData={handleExportData}
              // Modal/State Setters
              setShowSubtaskList={setShowSubtaskList}
              setShowDataLable={setShowDataLable}
              setShowlabel={setShowlabel}
              setShowOwnerLeadUsers={setShowOwnerLeadUsers}
              setIsOpen={setIsOpen} // Opens "Add Client"
            />
          </div>
        </div>
        {/*  */}

        {/* -----------Filters By Deparment--------- */}
        <div className="flex items-center overflow-x-auto hidden1 gap-1    py-1.5 max-lg:hidden">
         <DraggableDepartmentTabs
  departments={departments}
  activeDepartment={departmentFilter || "All"}
  getCount={getdepartmentJobCounts}
  onSelect={(dep) => {
    setActive(dep);
    setShowCompleted(false);
    setShowInactive(false);
    dispatch(setFilterId(""));
    setColumnFromOutsideTable("Department", dep === "All" ? "" : dep);
  }}
/>

          {/*  */}
          {/* -------------Filter Open Buttons-------- */}
          <span
            className={` p-1 rounded-md hover:shadow-md   mb-1  cursor-pointer border  ${
              activeBtn === "jobHolder" && showJobHolder && "bg-gray-200 "
            }`}
            onClick={() => {
              setActiveBtn("jobHolder");
              setShowJobHolder((prev) => !prev);
              setShowStatus(false);
            }}
            title="Filter by Job Holder"
          >
            <IoBriefcaseOutline className="h-6 w-6  cursor-pointer " />
          </span>

          {/* <span
            className={` p-1 rounded-md hover:shadow-md mb-1 cursor-pointer border ${
              activeBtn === "status" && showStatus && "bg-orange-500 text-white"
            }`}
            onClick={() => {
              setActiveBtn("status");
              setShowStatus(prev => !prev);

              setShowJobHolder(false);
            }}
            title="Filter by Job Status"
          >
            <MdAutoGraph className="h-6 w-6  cursor-pointer" />
          </span> */}
          {/* Edit Multiple Job */}
          <span
            className={` p-1 rounded-md hover:shadow-md mb-1 cursor-pointer border ${
              showEdit && "bg-orange-500 text-white"
            }`}
            onClick={() => {
              setShowEdit(!showEdit);
            }}
            title="Edit Multiple Jobs"
          >
            <MdOutlineModeEdit className="h-6 w-6  cursor-pointer" />
          </span>
          {/* Hide & Show */}
          <div className="relative">
            <div
              className={` p-1 rounded-md hover:shadow-md mb-1 cursor-pointer border ${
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
                className="fixed top-[11rem] right-[20%] z-[99] max-h-[80vh] overflow-y-auto hidden1  "
                ref={boxRef}
              >
                {renderColumnControls()}
              </div>
            )}
          </div>
          {/* Refresh */}
          <span
            className={` p-[6px] rounded-md hover:shadow-md mb-1 cursor-pointer border `}
            onClick={() => {
              // allClientData();
              allClientJobData();
              dispatch(setFilterId(""));
            }}
            title="Refresh Data"
          >
            <GrUpdate
              className={`h-5 w-5  cursor-pointer ${
                isLoad && "animate-spin text-sky-500"
              }`}
            />
          </span>

          <div
            className={` p-1 rounded-md hover:shadow-md mb-1  cursor-pointer border ${
              showUniqueClients && "bg-orange-500 text-white"
            }`}
            title="Clients"
            onClick={() => {
              setShowUniqueClients((prev) => !prev);
            }}
          >
            <BsPersonCheckFill className="h-6 w-6  cursor-pointer" />
          </div>
        </div>
        {/*  */}

        {/* <hr className="mb-1 bg-gray-200 w-full h-[1px] max-lg:hidden" /> */}

        {/* Update Bulk Jobs */}
        {showEdit && (
          <div className="w-full  py-2   ">
            <form
              onSubmit={updateBulkJob}
              className="w-full flex items-center flex-wrap gap-2 "
            >
              <div className="">
                <select
                  value={jobHolder}
                  onChange={(e) => setJobHolder(e.target.value)}
                  className={`${style.input} w-full`}
                  style={{ width: "7rem" }}
                >
                  <option value="empty">Assign</option>
                  {users.map((jobHold, i) => (
                    <option value={jobHold} key={i}>
                      {jobHold}
                    </option>
                  ))}
                </select>
              </div>
              <div className="">
                <select
                  value={lead}
                  onChange={(e) => setLead(e.target.value)}
                  className={`${style.input} w-full`}
                  style={{ width: "7rem" }}
                >
                  <option value="empty">Owner</option>
                  {ownerOptions.map((jobHold, i) => (
                    <option value={jobHold} key={i}>
                      {jobHold}
                    </option>
                  ))}
                </select>
              </div>
              <div className="">
                <select
                  value={leadUser}
                  onChange={(e) => setLeadUser(e.target.value)}
                  className={`${style.input} w-full`}
                  style={{ width: "7rem" }}
                >
                  <option value="empty">Lead</option>
                  {leadOptions.map((jobHold, i) => (
                    <option value={jobHold} key={i}>
                      {jobHold}
                    </option>
                  ))}
                </select>
              </div>
              <div className="inputBox" style={{ width: "8.5rem" }}>
                <input
                  type="date"
                  value={yearEnd}
                  onChange={(e) => setYearEnd(e.target.value)}
                  className={`${style.input} w-full `}
                />
                <span>Year End</span>
              </div>
              <div className="inputBox" style={{ width: "8.5rem" }}>
                <input
                  type="date"
                  value={jobDeadline}
                  onChange={(e) => setJobDeadline(e.target.value)}
                  className={`${style.input} w-full `}
                />
                <span>Job Deadline</span>
              </div>
              <div className="inputBox" style={{ width: "8.5rem" }}>
                <input
                  type="date"
                  value={currentDate}
                  onChange={(e) => setCurrentDate(e.target.value)}
                  className={`${style.input} w-full `}
                />
                <span>Job Date</span>
              </div>
              {/*  */}
              <div className="">
                <select
                  value={jobState}
                  onChange={(e) => setJobState(e.target.value)}
                  className={`${style.input} w-full`}
                  style={{ width: "6.5rem" }}
                >
                  <option value="empty">Status</option>
                  {statusInit.map((stat, i) => (
                    <option value={stat} key={i}>
                      {stat}
                    </option>
                  ))}
                  <option value={"Inactive"}>Inactive</option>
                </select>
              </div>
              <div className="">
                <select
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  className={`${style.input} w-full`}
                  style={{ width: "9rem" }}
                >
                  <option value="empty">Select Label</option>
                  {labelData?.map((label, i) => (
                    <option value={label._id} key={i}>
                      {label?.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="">
                <select
                  value={dataLabelId}
                  onChange={(e) => setDataLabelId(e.target.value)}
                  className={`${style.input} w-full`}
                  style={{ width: "9rem" }}
                >
                  <option value="empty">Select POC</option>
                  {dataLable?.map((data, i) => (
                    <option value={data?._id} key={i}>
                      {data?.name}
                    </option>
                  ))}
                </select>
              </div>
              {(auth?.user?.role?.name === "Admin" ||
                access.includes("Fee")) && (
                <div className="inputBox" style={{ width: "6rem" }}>
                  <input
                    type="text"
                    value={fee}
                    onChange={(e) => setFee(e.target.value)}
                    className={`${style.input} w-full `}
                  />
                  <span>Fee</span>
                </div>
              )}
              {auth?.user?.role?.name === "Admin" && (
                <div className="inputBox" style={{ width: "6rem" }}>
                  <input
                    type="text"
                    value={hours}
                    onChange={(e) => setHours(e.target.value)}
                    className={`${style.input} w-full `}
                  />
                  <span>Hours</span>
                </div>
              )}

              {(auth?.user?.role?.name === "Admin" ||
                access.includes("Source")) && (
                <div className="">
                  <select
                    value={source}
                    onChange={(e) => setSource(e.target.value)}
                    className={`${style.input} w-full`}
                    style={{ width: "8rem" }}
                  >
                    <option value="">Source</option>
                    {sources.map((sou, i) => (
                      <option value={sou} key={i}>
                        {sou}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {auth?.user?.role?.name === "Admin" && (
                <div className="">
                  <select
                    value={clientType}
                    onChange={(e) => setClientType(e.target.value)}
                    className={`${style.input} w-full`}
                    style={{ width: "8rem" }}
                  >
                    <option value="">Client Type</option>
                    {ctypes.map((ct, i) => (
                      <option value={ct} key={i}>
                        {ct}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="">
                <select
                  value={activeClient}
                  onChange={(e) => setActiveClient(e.target.value)}
                  className={`${style.input} w-full`}
                  style={{ width: "6.4rem" }}
                  title="Select Active Client"
                >
                  <option value="empty">Select AC</option>

                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>

              <div className="flex items-center justify-end pl-4">
                <button
                  className={`${style.button1} text-[15px] `}
                  type="submit"
                  disabled={isUpload}
                  style={{ padding: ".5rem 1rem" }}
                >
                  {isUpload ? (
                    <TbLoader2 className="h-5 w-5 animate-spin text-white" />
                  ) : (
                    <span>Save</span>
                  )}
                </button>
              </div>
            </form>
            <hr className="mb-1 bg-gray-300 w-full h-[1px] mt-4" />
          </div>
        )}

        {/* ----------Job_Holder Summery Filters---------- */}
        {showJobHolder && activeBtn === "jobHolder" && (
          <>
            <div className="w-full  py-1.5 max-lg:hidden border-t ">
              <div className="flex items-center flex-wrap gap-4">
                <DragDropContext onDragEnd={handleUserOnDragEnd}>
                  <Droppable droppableId="users" direction="horizontal">
                    {(provided) => (
                      <div
                        {...provided.droppableProps}
                        ref={provided.innerRef}
                        className="flex items-center gap-2 overflow-x-auto hidden1"
                      >
                        {selectedUsers?.map((user, index) => (
                          <Draggable
                            key={user}
                            draggableId={user}
                            index={index}
                          >
                            {(provided) => (
                              <div
                                className={`py-1 rounded-tl-md rounded-tr-md w-[5.8rem] sm:w-fit px-1 !cursor-pointer font-[400] text-[14px] text-gray-900 font-google ${
                                  assignedJobholderFilter === user &&
                                  "  border-b-2 text-orange-600 border-orange-600 "
                                }`}
                                ref={provided.innerRef}
                                {...provided.draggableProps}
                                {...provided.dragHandleProps}
                                onClick={() => {
                                  // setActive1(user);
                                  //filterByDepStat(user, active);

                                  setColumnFromOutsideTable(
                                    "Job_Status",
                                    "Progress",
                                  );
                                  setColumnFromOutsideTable("Assign", user);

                                  // if(auth.user?.role === "Admin" && (user === auth.user?.name) ) {
                                  //   setColumnFromOutsideTable("Job_Date", "Today");
                                  // } else {
                                  //    setColumnFromOutsideTable("Job_Date", "");
                                  // }
                                }}
                              >
                                {user} ({getuserJobCounts(user)})
                              </div>
                            )}
                          </Draggable>
                        ))}
                        {provided.placeholder}
                      </div>
                    )}
                  </Droppable>
                </DragDropContext>

                <div className=" border-l pl-5 ">
                  <OutsideFilter
                    setColumnFromOutsideTable={setColumnFromOutsideTable}
                    title={"Job_Date"}
                    columnFilters={columnFilters}
                  />
                </div>

                {status !== "inactive" && (
  <div className="flex items-center gap-2 border-l px-4">
    {statusInit
      ?.filter((stat) => statusVisibility[stat] !== false)
      .map((stat, i) => (
        <div
          key={stat}
          className={`
            py-1 px-3 rounded-full cursor-pointer
            font-[400] text-[14px] text-gray-900 font-google
            border-2 shadow-sm transition-all duration-150

            ${
              jobStatusFilter === stat
                ? "text-orange-600 border-orange-500  bg-orange-50 "
                : "hover:bg-gray-100"
            }
          `}
          onClick={() => {
            // Toggle behavior (Enterprise UX)
            if (jobStatusFilter === stat) {
              setColumnFromOutsideTable("Job_Status", undefined);
            } else {
              setColumnFromOutsideTable("Job_Status", stat);
            }
          }}
        >
          {stat} ({getjobStatusJobCounts(stat)})
        </div>
      ))}
  </div>
)}
              </div>
            </div>

            {/* <hr className="mb-1 bg-gray-300 w-full h-[1px]" /> */}
          </>
        )}

        {/* ----------Date Status Summery Filters---------- */}
        {showDue && activeBtn === "due" && (
          <>
            <hr className="mb-1 bg-gray-300 w-full h-[1px]" />
          </>
        )}

        {/* ----------Status Summery Filters---------- */}
        {showStatus && activeBtn === "status" && (
          <>
            <hr className="mb-1 bg-gray-300 w-full h-[1px]" />
          </>
        )}

        {/* ---------------------Data Table---------------- */}

        {showCompleted && activeBtn === "completed" ? (
          <div className="w-full min-h-screen relative">
            <CompletedJobs
              getSingleJobDetail={getSingleJobDetail}
              setCompanyName={setCompanyName}
              users={users}
              handleUpdateJobHolder={handleUpdateJobHolder}
              handleUpdateDates={handleUpdateDates}
              getStatus={getStatus}
              setJobId={setJobId}
              setIsComment={setIsComment}
              allClientJobData={allClientJobData}
            />
          </div>
        ) : showInactive && activeBtn === "inactive" ? (
          <div className="w-full min-h-screen relative">
            <InactiveClients
              getSingleJobDetail={getSingleJobDetail}
              setCompanyName={setCompanyName}
              users={users}
              handleUpdateJobHolder={handleUpdateJobHolder}
              handleUpdateDates={handleUpdateDates}
              getStatus={getStatus}
              setJobId={setJobId}
              setIsComment={setIsComment}
              allClientJobData={allClientJobData}
            />
          </div>
        ) : (
          <>
            <div className="w-full min-h-[20vh] relative ">
              <div className="h-full overflow-y-auto relative">
                <MaterialReactTable table={table} />
              </div>
            </div>
          </>
        )}
      </div>

      {/* ------------Add Client_Job Modal -------------*/}
      {isOpen && (
        <div className="fixed top-0 left-0 w-full min-h-full overflow-y-auto z-[999] bg-gray-100   flex items-center justify-center py-6  px-4">
          <NewJobModal
            setIsOpen={setIsOpen}
            allClientJobData={allClientJobData}
          />
        </div>
      )}

      {/*---------------Job Details---------------*/}

      {showDetail && (
        <div className="fixed inset-0 z-[499] flex items-center justify-center bg-black/30 backdrop-blur-sm">
          <div className="bg-gray-100 rounded-xl shadow-lg w-[95%] sm:w-[80%] md:w-[75%] lg:w-[70%] xl:w-[70%] 3xl:w-[60%]    py-4 px-5   ">
            <div className="h-full w-full flex flex-col justify-start items-center relative">
              <div className="flex items-center justify-between border-b px-4 py-2 self-start w-full">
                <h3 className="text-lg font-semibold">
                  Company: {companyName}
                </h3>
                <span
                  className="p-1 rounded-md bg-gray-50 border  hover:shadow-md hover:bg-gray-100"
                  onClick={() => setShowDetail(false)}
                >
                  <IoClose className="h-5 w-5 cursor-pointer" />
                </span>
              </div>

              <JobDetail
                clientId={clientId}
                handleStatus={handleStatusChange}
                allClientJobData={allClientJobData}
                handleDeleteJob={handleDeleteJob}
                users={users}
                setShowDetail={setShowDetail}

                usersData={usersData}
                initialTab={detailTab}


              />
            </div>
          </div>
        </div>
      )}
      {/* ------------Comment Modal---------*/}
{isComment && (
  <AnchoredPopover open={isComment} anchorEl={commentAnchorEl} onClose={closeComment}>
    {(maxHeight) => (
      <JobCommentModal
      setIsComment={setIsComment}
            jobId={jobId}
            setJobId={setJobId}
            users={users}
            type={"Jobs"}
            getTasks1={allClientJobData}
            page={"job"}
 
        anchored
        maxHeight={maxHeight}
      />
    )}
  </AnchoredPopover>
)}
     

      {/* -------------Stop Timer Btn-----------*/}
      {isShow && (
        <div className="fixed top-0 left-0 z-[999] w-full h-full bg-gray-300/80 flex items-center justify-center">
          <div className="w-[35rem] rounded-md bg-white shadow-md">
            <div className="flex  flex-col gap-3 ">
              <div className=" w-full flex items-center justify-between py-2 mt-1 px-4">
                <h3 className="text-[19px] font-semibold text-gray-800">
                  Enter End Note
                </h3>
                <span
                  onClick={() => {
                    setIsShow(false);
                  }}
                >
                  <IoClose className="text-black cursor-pointer h-6 w-6 " />
                </span>
              </div>
              <hr className="w-full h-[1px] bg-gray-500 " />
              <div className="flex items-start px-4 py-2 ">
                {activity === "Chargeable" ? (
                  <button
                    className={`px-4 h-[2.6rem] min-w-[5rem] flex items-center justify-center  rounded-md cursor-pointer shadow-md  text-white border-none outline-none bg-green-500 hover:bg-green-600`}
                    onClick={() => setActivity("Non-Chargeable")}
                    style={{ width: "8rem", fontSize: "14px" }}
                  >
                    Chargeable
                  </button>
                ) : (
                  <button
                    className={`px-4 h-[2.6rem] min-w-[5rem] flex items-center justify-center  rounded-md cursor-pointer shadow-md  text-white border-none outline-none bg-red-500 hover:bg-red-600`}
                    onClick={() => setActivity("Chargeable")}
                    style={{ width: "9rem", fontSize: "14px" }}
                    disabled={isNonChargeable}
                  >
                    Non-Chargeable
                  </button>
                )}
              </div>
              <div className=" w-full px-4 py-2 flex-col gap-4">
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Add note here..."
                  className="w-full h-[6rem] rounded-md resize-none py-1 px-2 border-2 border-gray-700"
                />
                <div className="flex items-center justify-end mt-4">
                  <button
                    className={`${style.btn} flex items-center justify-center space-x-1`}
                    onClick={handleStopTimer}
                    disabled={isSubmitting} // Optional: disable button while submitting
                  >
                    {isSubmitting ? (
                      <span className="flex space-x-1">
                        <span className="w-2 h-2 bg-white rounded-full animate-bounce"></span>
                        <span className="w-2 h-2 bg-white rounded-full animate-bounce animation-delay-150"></span>
                        <span className="w-2 h-2 bg-white rounded-full animate-bounce animation-delay-300"></span>
                      </span>
                    ) : (
                      "Submit"
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ---------------Add label------------- */}
      {showlabel && (
        <div className="fixed top-0 left-0 z-[999] w-full h-full bg-gray-300/70 flex items-center justify-center">
          <AddLabel
            setShowlabel={setShowlabel}
            type={"job"}
            getLabels={getlabel}
          />
        </div>
      )}

      {/* ---------------Add Data label------------- */}
      {showDataLable && (
        <div className="fixed top-0 left-0 z-[999] w-full h-full bg-gray-300/70 flex items-center justify-center">
          <AddDataLabel
            setShowDataLable={setShowDataLable}
            getDatalable={getDatalable}
          />
        </div>
      )}

      {/* ---------------Add Quick List------------- */}
      {showQuickList && (
        <div className="fixed top-0 left-0 z-[999] w-full h-full bg-gray-300/70 flex items-center justify-center">
          <HandleQualityModal
            setShowQuickList={setShowQuickList}
            getQuickList={getQuickList}
          />
        </div>
      )}

      {/* ---------------New Ticket Modal------------- */}
      {showNewTicketModal && (
        <div className="fixed top-0 left-0 z-[999] w-full h-full bg-gray-300/70 flex items-center justify-center">
          {/* <NewTicketModal
            setShowSendModal={setShowNewTicketModal}
            
            clientCompanyName={clientCompanyName}
          /> */}

          <SendEmailModal
            onClose={() => setShowNewTicketModal(false)}
            onSuccess={() => setShowNewTicketModal(false)}
            defaults={{
              clientId: clientCompanyId,
            }}
          />
        </div>
      )}

      {/* ---------------New Ticket Modal------------- */}
      {showSubtaskList && (
        <div className="fixed top-0 left-0 z-[999] w-full h-full bg-gray-300/70 flex items-center justify-center">
          <SubtaskListManager
            onApplyList={(subtasks) => {}}
            onClose={() => setShowSubtaskList(false)}
          />
        </div>
      )}

      {/* ---------------Owner & Lead Users (admin)------------- */}
      {showOwnerLeadUsers && isAdmin(auth) && (
        <div className="fixed top-0 left-0 z-[999] w-full h-full bg-gray-300/70 flex items-center justify-center">
          <OwnerLeadUsersModal
            users={usersData}
            ownerUsers={ownerUsers}
            leadUsers={leadUsers}
            onSave={saveOwnerLeadUsers}
            onClose={() => setShowOwnerLeadUsers(false)}
          />
        </div>
      )}




      <JobWorkflowDrawer
  job={workflowJob}
  users={usersData}
  canManage={isAdmin(auth)}
  onClose={() => setWorkflowJob(null)}
/>


{/* <MyStepsDrawer
  open={showMySteps}
  onClose={() => setShowMySteps(false)}
  onOpenJob={openJobWorkflowTab}
/> */}
 
    </>
  );
}
