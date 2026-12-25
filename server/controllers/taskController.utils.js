

import mongoose from "mongoose";





const ALL_DATE_FILTERS = [
  "Expired",
  "Today",
  "Tomorrow",

  "In 2 days",   // ← NEW
  "In 3 days",   // ← NEW

  "Yesterday",
  "Last 7 days",
  "Last 15 days",
  "Last 30 Days",

  "In 7 days",
  "In 15 days",
  "In 30 Days",
  "In 60 Days",

  "This Month",
  "Last Month",

  "This Year",
  "Last Year",

  "Last 12 months",
  "Upcoming",
];


const getDatePresetRange = (preset) => {
  const today = new Date();

  const startOfToday = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate()
  );

  const endOfToday = new Date(startOfToday);
  endOfToday.setDate(endOfToday.getDate() + 1);

  switch (preset) {
    /* -------------------- PAST -------------------- */

    case "Expired":
      return {
        $lt: startOfToday,
      };

    case "Yesterday": {
      const yesterday = new Date(startOfToday);
      yesterday.setDate(yesterday.getDate() - 1);

      return {
        $gte: yesterday,
        $lt: startOfToday,
      };
    }




    case "Last 7 days": {
      const start = new Date(startOfToday);
      start.setDate(start.getDate() - 7);

      return {
        $gte: start,
        $lt: startOfToday,
      };
    }

    case "Last 15 days": {
      const start = new Date(startOfToday);
      start.setDate(start.getDate() - 15);

      return {
        $gte: start,
        $lt: startOfToday,
      };
    }

    case "Last 30 Days": {
      const start = new Date(startOfToday);
      start.setDate(start.getDate() - 30);

      return {
        $gte: start,
        $lt: startOfToday,
      };
    }

    case "Last Month": {
      const start = new Date(
        today.getFullYear(),
        today.getMonth() - 1,
        1
      );

      const end = new Date(
        today.getFullYear(),
        today.getMonth(),
        1
      );

      return {
        $gte: start,
        $lt: end,
      };
    }

    case "Last Year": {
      const start = new Date(
        today.getFullYear() - 1,
        0,
        1
      );

      const end = new Date(
        today.getFullYear(),
        0,
        1
      );

      return {
        $gte: start,
        $lt: end,
      };
    }

    case "Last 12 months": {
      const start = new Date(startOfToday);
      start.setMonth(start.getMonth() - 12);

      return {
        $gte: start,
        $lt: startOfToday,
      };
    }

    /* -------------------- TODAY -------------------- */

    case "Today":
      return {
        $gte: startOfToday,
        $lt: endOfToday,
      };

    /* -------------------- FUTURE -------------------- */

    case "Tomorrow": {
      const tomorrow = new Date(startOfToday);
      tomorrow.setDate(tomorrow.getDate() + 1);

      const nextDay = new Date(tomorrow);
      nextDay.setDate(nextDay.getDate() + 1);

      return {
        $gte: tomorrow,
        $lt: nextDay,
      };
    }



        /* -------------------- NEW: exact single days -------------------- */

case "2 days later": {
  // Day after tomorrow (today + 2)
  const day = new Date(startOfToday);
  day.setDate(day.getDate() + 2);

  const nextDay = new Date(day);
  nextDay.setDate(nextDay.getDate() + 1);

  return {
    $gte: day,
    $lt: nextDay,
  };
}

case "3 days later": {
  // 3rd day from today (today + 3)
  const day = new Date(startOfToday);
  day.setDate(day.getDate() + 3);

  const nextDay = new Date(day);
  nextDay.setDate(nextDay.getDate() + 1);

  return {
    $gte: day,
    $lt: nextDay,
  };
}





    case "In 7 days": {
      const future = new Date(startOfToday);
      future.setDate(future.getDate() + 7);

      return {
        $gte: startOfToday,
        $lte: future,
      };
    }

    case "In 15 days": {
      const future = new Date(startOfToday);
      future.setDate(future.getDate() + 15);

      return {
        $gte: startOfToday,
        $lte: future,
      };
    }

    case "In 30 Days": {
      const future = new Date(startOfToday);
      future.setDate(future.getDate() + 30);

      return {
        $gte: startOfToday,
        $lte: future,
      };
    }

    case "In 60 Days": {
      const future = new Date(startOfToday);
      future.setDate(future.getDate() + 60);

      return {
        $gte: startOfToday,
        $lte: future,
      };
    }

case "Upcoming": {
  // Tasks from day +4 onward (after the 3-day window)
  const afterThreeDays = new Date(startOfToday);
  afterThreeDays.setDate(afterThreeDays.getDate() + 4);

  return {
    $gte: afterThreeDays,
  };
}

    /* -------------------- CURRENT PERIODS -------------------- */

    case "This Month": {
      const start = new Date(
        today.getFullYear(),
        today.getMonth(),
        1
      );

      const end = new Date(
        today.getFullYear(),
        today.getMonth() + 1,
        1
      );

      return {
        $gte: start,
        $lt: end,
      };
    }

    case "This Year": {
      const start = new Date(
        today.getFullYear(),
        0,
        1
      );

      const end = new Date(
        today.getFullYear() + 1,
        0,
        1
      );

      return {
        $gte: start,
        $lt: end,
      };
    }

    default:
      return null;
  }
};











const applyDateFilter = (
  query,
  field,
  value
) => {

  if (!value) return;

  let parsed;

  try {
    parsed =
      typeof value === "string"
        ? JSON.parse(value)
        : value;
  } catch {
    parsed = value;
  }

  // ✅ Preset
  if (parsed?.type === "preset") {

    const presetQuery =
      getDatePresetRange(parsed.value);

    if (presetQuery) {
      query[field] = presetQuery;
    }

  }

  // ✅ Range
  else if (parsed?.type === "range") {

    const start = new Date(parsed.from);

    const end = new Date(parsed.to);
    end.setDate(end.getDate() + 1);

    query[field] = {
      $gte: start,
      $lt: end,
    };

  }

  // ✅ Single Date fallback
  else {

    const start = new Date(parsed);
    const end = new Date(parsed);

    end.setDate(end.getDate() + 1);

    query[field] = {
      $gte: start,
      $lt: end,
    };
  }
};












export const columnFieldMap = {
  clientName: "clientName",
  companyName: "companyName",
  Status: "dueStatus",
  
  Assign: "jobHolder",
  Owner: "lead",
  Year_End: "yearEnd",
  Deadline: "deadline",
  Job_Date: "jobDate",
  Job_Status: "jobStatus",
  Department: "jobName",
  
  Hrs: "totalHours",
  Budget: "totalTime",

  email: "email",
  phone: "phone",

  Labels: "label",

  Source: "source",
  Partner: "partner",
  ClientType: "clientType",

  




  
};





export const buildTasksQuery = (queryParams) => {

  const {
    _id,
    status = "progress",
    search,

    taskStatus,
    taskRef,
    projectId,
    task,

    jobHolder,
    leadUser,
    lead,
    startDate,
    deadline,
    taskDate,
    dueStatus, // due status
 

    estimate_Time,
    hours,
    labal,
    recurring,

     allowedProjectIds, // 👈 add this

  
  } = queryParams;

  const query = {};

  
 

  if (status === "progress") {
    query.status =  { $ne: "completed" }
     

  }


  if (status === "completed") {
    query.status =  { $eq: "completed" }
  }

  
  

    if (taskStatus && status !== "completed") {
    query.status = taskStatus;
  }

  

  
  

  /*
  ==========================================
  BASIC FILTERS
  ==========================================
  */
    if (_id) {
    query._id =  new mongoose.Types.ObjectId(_id);
    
  }
  

    if (taskRef) {
      const cleaned = taskRef.toString().replace(/[^0-9]/g, "");

      if (cleaned) {
        const numericRef = Number(cleaned);

        if (!isNaN(numericRef)) {
          query.taskRef = numericRef;
        }
      }
    }


let projectFilter;

if (projectId && mongoose.Types.ObjectId.isValid(projectId)) {
  projectFilter = new mongoose.Types.ObjectId(projectId);
}

if (allowedProjectIds) {
  const allowedIds = allowedProjectIds
    .filter((id) => mongoose.Types.ObjectId.isValid(id))
    .map((id) => new mongoose.Types.ObjectId(id));

  if (projectFilter) {
    // A specific project was requested — it must also be one the user can access
    const isAllowed = allowedIds.some((id) => id.equals(projectFilter));
    projectFilter = isAllowed ? projectFilter : { $in: [] }; // forces zero results
  } else {
    projectFilter = { $in: allowedIds };
  }
}

if (projectFilter !== undefined) {
  query.project = projectFilter;
}






 
 if (jobHolder === "empty") {
    // Matches if jobHolder is null, undefined (missing), or an empty string
    query.jobHolder = { $in: [null, "", "empty"] };
  } else if (jobHolder) {
    // Normal search for a specific jobHolder ID/string
    query.jobHolder = jobHolder;
  }

    if (leadUser) {
    query.leadUser = leadUser;
  }


  if (lead) {
    query.lead = lead;
  }


  if(recurring) {
    query.recurring = recurring;
  }

  if (labal) {
    query["labal.name"] = labal;
  }

 
  







  /*
  ==========================================
  EMAIL / PHONE SEARCH
  ==========================================
  */

  if (task) {
    const normalizedTask = task.toLowerCase().trim();

    query.task = {
      $regex: normalizedTask,
      $options: "i",
    };
  }

 
  /*
  ==========================================
  ENTERPRISE DATE FILTERS
  ==========================================
  */

  applyDateFilter(
    query,
    "startDate",
    startDate
  );

    applyDateFilter(
    query,
    "deadline",
    deadline
  );

    applyDateFilter(
    query,
    "taskDate",
    taskDate
  );
 
  /*
  ==========================================
  DUE STATUS FILTER (SERVER SIDE)
  ==========================================
  */

if (dueStatus) {
  const normalizedDueStatus = dueStatus.toLowerCase().trim();

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const endOfToday = new Date();
  endOfToday.setHours(23, 59, 59, 999);

  /*
  ==========================================
  OVERDUE
  deadline < today
  ==========================================
  */

  if (normalizedDueStatus === "overdue") {
    query.deadline = {
      ...(query.deadline || {}),
      $lt: startOfToday,
    };
  }

  /*
  ==========================================
  DUE
  startDate <= today AND deadline >= today
  ==========================================
  */

else if (normalizedDueStatus === "due") {
  const endOfToday = new Date();
  endOfToday.setHours(23, 59, 59, 999);

  query.startDate = {
    ...(query.startDate || {}),
    $lte: endOfToday,   // startDate is today or earlier (cover full day)
  };

  query.deadline = {
    ...(query.deadline || {}),
    $gte: startOfToday,        // deadline is today midnight or later (not overdue)
  };
}

  /*
  ==========================================
  UPCOMING
  startDate > today
  ==========================================
  */

  else if (normalizedDueStatus === "upcoming") {
    query.startDate = {
      ...(query.startDate || {}),
      $gt: endOfToday,
    };
  }
}

  /*
  ==========================================
  GLOBAL SEARCH
  ==========================================
  */

if (search) {
  const normalizedSearch = search.trim();

  // Extract numbers for jobRef search
  const cleanedNumber = normalizedSearch.replace(/[^0-9]/g, "");
  const numericRef = Number(cleanedNumber);

  const orConditions = [
    {
      clientName: {
        $regex: normalizedSearch,
        $options: "i",
      },
    },
    {
      companyName: {
        $regex: normalizedSearch,
        $options: "i",
      },
    },
    {
      email: {
        $regex: normalizedSearch,
        $options: "i",
      },
    },
  ];

  // ✅ Add jobRef numeric search only if valid number
  if (cleanedNumber && !isNaN(numericRef)) {
    orConditions.push({
      jobRef: numericRef,
    });
  }

  query.$or = orConditions;
}


   return query;
};


/*
==========================================
MANUAL TASK ORDER (drag and drop)
==========================================
*/

// Every user has their own order. A task's place in a user's list is named by
// a task id: "this task sits where that task was created". By default it is
// the task's own id, so a list the user never dragged is in creation order,
// exactly as sorting by _id gives it. A drag hands the places of the visible
// tasks back out in the new sequence and stores them on the tasks, in
// `orderByUser`, under the id of the user who dragged.
//
// Returns the path of one user's value ("orderByUser.<user id>"), or null when
// the id is not a usable one.
export const getTaskOrderPath = (userId) => {
  const id = userId == null ? "" : String(userId);
  return /^[a-f\d]{24}$/i.test(id) ? `orderByUser.${id.toLowerCase()}` : null;
};

// Sort key of the Tasks list for one user: the place the user gave the task,
// or the task's own id when they never dragged it. Sort by this, then by _id.
export const getTaskOrderExpr = (userId) => {
  const path = getTaskOrderPath(userId);

  return path ? { $ifNull: [`$${path}`, "$_id"] } : "$_id";
};

// The same value as getTaskOrderExpr, for a task that is already in memory.
// Given as a lowercase hex string: these compare the way ObjectIds sort.
export const getTaskOrderValue = (task, userId) => {
  const places = task.orderByUser;
  const key = String(userId).toLowerCase();
  const own = places instanceof Map ? places.get(key) : places?.[key];

  return String(own ?? task._id).toLowerCase();
};

/**
 * Works out one user's new places after a drag.
 *
 * orderedIds: the tasks the user sees, in their new sequence.
 * tasks:      those same tasks as stored ({ _id, orderByUser }).
 * userId:     the user who dragged; only their places are read and changed.
 *
 * The group keeps the places it already holds and only hands them out in the
 * new sequence, so tasks on other pages or hidden by a filter do not move.
 * Returns only the tasks whose place changes: [{ _id, order }].
 */
export const planTaskReorder = (orderedIds, tasks, userId) => {
  const byId = new Map(
    tasks.map((task) => [String(task._id).toLowerCase(), task]),
  );

  // Ids that no longer exist (deleted meanwhile) are skipped
  const ids = orderedIds
    .map((id) => String(id).toLowerCase())
    .filter((id) => byId.has(id));

  const slots = [
    ...new Set(ids.map((id) => getTaskOrderValue(byId.get(id), userId))),
  ];

  // Two tasks can only hold the same place when two drags were saved at the
  // same moment. Make up for it with the own place of a task of the group
  // that is free, otherwise those two could never be told apart again.
  if (slots.length < ids.length) {
    const taken = new Set(slots);

    for (const id of ids) {
      if (slots.length === ids.length) break;
      if (taken.has(id)) continue;

      slots.push(id);
      taken.add(id);
    }
  }

  slots.sort();

  return ids
    .map((id, index) => ({ _id: id, order: slots[index] }))
    .filter(
      ({ _id, order }) => getTaskOrderValue(byId.get(_id), userId) !== order,
    );
};


























 








 