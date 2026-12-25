import activityModel from "../models/activityModel.js";
import jobsModel from "../models/jobsModel.js";
import labelModel from "../models/labelModel.js";
import userModel from "../models/userModel.js";
import XLSX from "xlsx";
import moment from "moment";
// import redisClient from "../utils/redisClient.js";
import { scheduleNotification } from "../utils/customFns/scheduleNotification.js";
import { emitJobUpdate } from "../utils/customFns/emitJobUpdate.js";
import subtaskListModel from "../models/subtaskListModel.js";
import { buildJobsQuery, } from "./jobController.utils.js";
import { getAuthUser } from "../utils/getAuthUser.js";
import { hasPermission, isAdmin } from "../utils/checkPermission.js";
import { maskEmail, maskPhone } from "../utils/mask.js";
import { trackUserUsageByName } from "../services/user.service.js";
import goalModel from "../models/goalModel.js";
import { buildLabels, getWeeklyGoalTotals, parseRequestedUsers, resolveUsers } from "./shared.utils.js";
import { buildJobDateRange, getJobGoalTargets, JOB_DATE_BASES, JOB_METRICS, jobsPipeline, MAX_DAILY_RANGE_DAYS, VALID_VIEWS } from "./jobChart.utils.js";
import { buildCompletedCopy, getNextJobDates } from "./jobController/createDublicateJob.utils.js";

const currentDateTime = moment().format("YYYY-MM-DD HH:mm:ss");

const MAX_EXPORT_ROWS = 50000; // safety cap

const PROGRESS_SELECT_STRING =
  "clientName companyName regNumber email phone fee currentDate totalHours totalTime jobRef job.docLink job.jobName job.yearEnd job.jobDeadline job.workDeadline job.jobStatus job.lead job.leadUser job.jobHolder comments._id comments.status label source data activeClient clientType partner clientPaidFee";

const COMPLETED_SELECT_STRING = `prepared review filed ${PROGRESS_SELECT_STRING}`;
// Create Job
export const createJob = async (req, res) => {
  try {
    const {
      clientName,
      regNumber,
      companyName,
      email,
      phone,
      totalHours,
      currentDate,
      source,
      clientType,
      partner,
      country,
      fee,
      ctLogin,
      pyeLogin,
      trLogin,
      vatLogin,
      ctPassword,
      pyePassword,
      trPassword,
      vatPassword,
      authCode,
      utr,
      personalCode,
      isActive,
      clientPaidFee,
      jobs,
    } = req.body;

    // Check for required fields
    if (!clientName) {
      return res.status(400).send({
        success: false,
        message: "Client name is required!",
      });
    }
    if (!companyName) {
      return res.status(400).send({
        success: false,
        message: "Company name is required!",
      });
    }

    if (jobs.length === 0) {
      return res.status(400).send({
        success: false,
        message: "At least one job is required!",
      });
    }

    const createdJobs = await Promise.all(
      jobs.map(async (job) => {

 
        // 🟠 Step 1: Fetch Subtask Template
        let subtasksFromTemplate = [];
        if (job.subtaskTemplate) {
          const template = await subtaskListModel.findOne({ name: job.subtaskTemplate });
          if (template) {
            subtasksFromTemplate = template.items.map((item) => ({
              subTask: item.title,
              status: "process",
            }));
          }
        }






        const client = new jobsModel({
           subtasks: subtasksFromTemplate, // 🟢 Attach subtasks here
          clientName,
          regNumber,
          companyName,
          email,
          phone,
          totalHours,
          currentDate: currentDate || undefined,
          source,
          clientType,
          partner,
          country,
          fee: job.fee || "",
          ctLogin,
          pyeLogin,
          trLogin,
          vatLogin,
          ctPassword,
          pyePassword,
          trPassword,
          vatPassword,
          authCode,
          utr,
          personalCode,
          isActive,
          clientPaidFee: clientPaidFee || "0",
          job: {
            jobName: job.jobName,
            yearEnd: job.yearEnd || new Date().toISOString(),
            jobDeadline: job.jobDeadline || new Date().toISOString(),
            workDeadline: job.workDeadline || new Date().toISOString(),
            hours: job.hours,
            fee: job.fee,
            lead: job.lead,         //CL.Owner
            jobHolder: job.jobHolder,   //Assigned To
            leadUser: job.leadUser,   //Job.Owner

            jobStatus: job.jobStatus || "",
          },
        });

        // Push activity to activities array
        client.activities.push({
          user: req.user.user._id,
          activity: `${req.user.user.name} has created this job.`,
        });

        // Save the client with the current job
        return await client.save();
      })
    );

    // Add Activity Log
    const user = req.user.user;
    if (createdJobs) {
      activityModel.create({
        user: user._id,
        action: `${user.name.trim()} is create a Job: ${companyName}`,
        entity: "Jobs",
        details: `Job Details:
        - Company Name: ${companyName}
        - Job Client: ${clientName || "No client provided"}
        - Created At: ${currentDateTime}`,
      });
    }






    
    // 🔹 Send Notifications to ALL job holders
    for (const job of createdJobs) {
      if (req.user?.user?.name !== job?.job?.jobHolder) {
        const jobHolderUser = await userModel.findOne({ name: job.job.jobHolder });

        if (jobHolderUser) {
          const payload = {
            title: "New Job Assigned",
            redirectLink: "/job-planning",
            description: `${req.user.user.name} assigned a new job of "${job.job.jobName}"`,
            taskId: `${job._id}`,
            userId: jobHolderUser._id,
            type: "job_assigned",
            entityType: "job",
          };

          scheduleNotification(true, payload);
          emitJobUpdate(true, { userId: jobHolderUser._id, updated_job: null });
        }
      }
    }




 




    //  await redisClient.del('all_jobs');

    return res.status(200).send({
      success: true,
      message: "New client created and jobs added successfully",
      jobs: createdJobs,
    });
  } catch (error) {
    console.error(error);
    res.status(500).send({
      success: false,
      message: "Error while creating job!",
      error: error.message,
    });
  }
};

// Get All Clients
export const getAllClients = async (req, res) => {

  const redisKey = 'all_jobs';


  try {

    // const cachedJobs = await redisClient.get(redisKey);
    // if (cachedJobs) {
    //   console.log('✅ Redis cache hit');

    //   const response = {
    //     success: true,
    //     message: "All clients",
    //     clients: JSON.parse(cachedJobs),
    //   }

    //   return res.json(response);
    // }





    const clients = await jobsModel
      .find({
          status: { $eq: "process" },

        //  $or: [
        //     {status: { $in: ["process", ""] }},    // status = ""
        //     { status: { $exists: false } } // status field does not exist
        //   ],

          // add eq
        "job.jobStatus": { $ne: "Inactive" },
        // "job.jobStatus": { $in: ["Quote", "Data", "Progress", "Queries", "Approval", "Submission", "Billing", "Feedback", "", "empty"] },
      })
      .select(
        "clientName companyName regNumber email phone fee currentDate totalHours totalTime jobRef job.jobName job.yearEnd job.jobDeadline job.workDeadline job.jobStatus job.lead job.jobHolder comments._id comments.status label source data activeClient clientType partner clientPaidFee"
      )
      .populate("data").lean();







      

    // await redisClient.setEx(redisKey, 300, JSON.stringify(clients)); // TTL = 60 seconds
    // console.log('🆕 Redis cache set');




    res.status(200).send({
      success: true,
      message: "All clients",
      clients: clients,
    });

    // sendDatatoGoogleSheet();
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "Error while get all job!",
      error: error,
    });
  }
};
// Get Ticket Clients
export const getTicketClients = async (req, res) => {
  try {
    const uniqueCompanies = await jobsModel.aggregate([
      {
        $match: { status: { $ne: "completed" } },
      },
       {
    $sort: { _id: 1 },  // ← sort first, so $first is always the oldest doc
  },
      {
        $group: {
          _id: "$companyName",
          clientName: { $first: "$clientName" },
          email: { $first: "$email" },
          phone: { $first: "$phone" },
          id: { $first: "$_id" },
          partners: { $push: "$partner" },
        },
      },
      {
        $project: {
          _id: 0,
          companyName: "$_id",
          clientName: 1,
          email: 1,
          phone: 1,
          id: 1,
          // Brand (stored as "partner" on jobs): the first non-empty value among the company's jobs
          partner: {
            $ifNull: [
              {
                $arrayElemAt: [
                  {
                    $filter: {
                      input: "$partners",
                      as: "p",
                      cond: { $gt: ["$$p", ""] },
                    },
                  },
                  0,
                ],
              },
              "",
            ],
          },
        },
      },
    ]);

    res.status(200).send({
      success: true,
      message: "All clients",
      clients: uniqueCompanies,
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "Error while get all job!",
      error: error,
    });
  }
};








































// Update Client Fee
export const updateFee = async (req, res) => {
  try {
    const clientId = req.params.id;
    const { fee } = req.body;
    if (!fee) {
      return res.status(400).send({
        success: false,
        message: "Fee is required!",
      });
    }

    if (!clientId) {
      return res.status(400).send({
        success: false,
        message: "Job id is required!",
      });
    }

 

    // Fetch the job first to get the old fee
    const clientJobBeforeUpdate = await jobsModel.findById(clientId);

    if (!clientJobBeforeUpdate) {
      // Handle case where job is not found
      return res.status(404).json({ message: "Job not found." });
    }

    const oldFee = clientJobBeforeUpdate.fee;

    const clientJob = await jobsModel.findByIdAndUpdate(
      { _id: clientId },
      { $set: { "fee": fee, "job.fee": fee } },
      { new: true }
    );

    // Push activity to activities array
    clientJob.activities.push({
      user: req.user.user._id,
      activity: `${req.user.user.name} updated job fee from "${oldFee ? oldFee : "empty"}" to "${fee}".`,
    });

    await clientJob.save();

    // await redisClient.del('all_jobs');


     if (req.user?.user?.name !== clientJob?.job?.jobHolder) {
          const notiUser = await userModel
            .findOne({ name: clientJob?.job?.jobHolder })
            .select("_id");
          if (notiUser) {
            emitJobUpdate(true, { userId: notiUser._id, updated_job: null });
          }
        }





    res.status(200).send({
      success: true,
      message: "Job Fee updated successfully!",
      clientJob: clientJob,
    });

    // Add Activity Log
    const user = req.user.user;
    if (clientJob) {
      activityModel.create({
        user: user._id,
        action: `${user.name.trim()} is update a job fee.`,
        entity: "Jobs",
        details: `Job Details:
          - Company Name: ${clientJob.companyName}
          - Job Client: ${clientJob.clientName || "No client provided"}
          - Created At: ${currentDateTime}`,
      });
    }
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "Error in update job fee !",
      error: error,
    });
  }
};





// Update Client Status
export const updateStatus = async (req, res) => {
  try {
    const jobId = req.params.id;
    const { status } = req.body;
    if (!status) {
      return res.status(400).send({
        success: false,
        message: "Status is required!",
      });
    }

    if (!jobId) {
      return res.status(400).send({
        success: false,
        message: "Job id is required!",
      });
    }

    // ───────────────────────────────────────────────
    // Only admin is allowed to set status to "inactive"
    // ───────────────────────────────────────────────
    if (status?.toLowerCase() === "inactive") {
    
      if (!isAdmin(req)) {
        return res.status(403).send({
          success: false,
          message: "Only admin can update the status to inactive.",
        });
      }
    }


     // Fetch the job first to get the old fee
    const clientJobBeforeUpdate = await jobsModel.findById(jobId);

    if (!clientJobBeforeUpdate) {
      // Handle case where job is not found
      return res.status(404).json({ message: "Job not found." });
    }

    const oldStatus = clientJobBeforeUpdate.job.jobStatus;



    const clientJob = await jobsModel.findByIdAndUpdate(
      { _id: jobId },
      { $set: { "job.jobStatus": status } },
      { new: true }
    );

    // Push activity to activities array
    clientJob.activities.push({
      user: req.user.user._id,
      activity: `${req.user.user.name} updated job status from "${oldStatus ? oldStatus : "empty"}" to "${status}".`,
    });

    await clientJob.save();


         if (req.user?.user?.name !== clientJob?.job?.jobHolder) {
          const notiUser = await userModel
            .findOne({ name: clientJob?.job?.jobHolder })
            .select("_id");
          if (notiUser) {
            emitJobUpdate(true, { userId: notiUser._id, updated_job: null });
          }
        }



    // await redisClient.del('all_jobs');
    res.status(200).send({
      success: true,
      message: "Job status updated successfully!",
      clientJob: clientJob,
    });

    // Add Activity Log
    const user = req.user.user;
    if (clientJob) {
      activityModel.create({
        user: user._id,
        action: `${user.name.trim()} is update a job status.`,
        entity: "Jobs",
        details: `Job Details:
          - Company Name: ${clientJob.companyName}
          - Job Client: ${clientJob.clientName || "No client provided"}
          - Created At: ${currentDateTime}`,
      });
    }
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "Error in update job status !",
      error: error,
    });
  }
};






// Update Client Lead
export const updateActiveClient = async (req, res) => {
  try {
    const jobId = req.params.id;
    const { activeClient } = req.body;
    if (!activeClient) {
      return res.status(400).send({ success: false, message: "activeClient value is required!", });
    }

    if (!jobId) {
      return res.status(400).send({ success: false, message: "Job id is required!", });
    }

  
    
    const clientJob = await jobsModel.findByIdAndUpdate(
      jobId,
      {
        $set: { activeClient: activeClient },
        $push: {
          activities: {
            user: req.user.user._id,
            activity: `${req.user.user.name} has updated activeClient from "${activeClient === "active" ? "inactive" : "active"}" to "${activeClient}".`,
          },
        },
      },
      { new: true }
    );


      if (req.user?.user?.name !== clientJob?.job?.jobHolder) {
      const notiUser = await userModel
        .findOne({ name: clientJob?.job?.jobHolder })
        .select("_id");
      if (notiUser) {
        emitJobUpdate(true, { userId: notiUser._id, updated_job: null });
      }
    }

    res.status(200).send({
      success: true,
      message: "Active Client in Job updated successfully!",
      clientJob: clientJob,
    });

    // Add Activity Log
    const user = req.user.user;
    if (clientJob) {
      activityModel.create({
        user: user._id,
        action: `${user.name.trim()} has updated the job client from "${activeClient === "active" ? "inactive" : "active"}" to "${activeClient}"..`,
        entity: "Jobs",
        details: `Job Details:
          - Company Name: ${clientJob.companyName}
          - Job Client: ${clientJob.clientName || "No client provided"}
          - Created At: ${currentDateTime}`,
      });
    }
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "Error in update job lead !",
      error: error,
    });
  }
};

























// Update Client Lead
export const updateLead = async (req, res) => {
  try {
    const jobId = req.params.id;
    const { lead } = req.body;
    if (!lead) {
      return res.status(400).send({
        success: false,
        message: "Lead user is required!",
      });
    }

    if (!jobId) {
      return res.status(400).send({
        success: false,
        message: "Job id is required!",
      });
    }

    // Fetch the job first to get the old fee
    const clientJobBeforeUpdate = await jobsModel.findById(jobId);

    if (!clientJobBeforeUpdate) {
      // Handle case where job is not found
      return res.status(404).json({ message: "Job not found." });
    }

    const oldLead = clientJobBeforeUpdate.job.lead;

    const clientJob = await jobsModel.findByIdAndUpdate(
      { _id: jobId },
      { $set: { "job.lead": lead } },
      { new: true }
    );

    // Push activity to activities array
    clientJob.activities.push({
      user: req.user.user._id,
      activity: `${req.user.user.name} has updated job owner from "${oldLead ? oldLead : "empty"}" to "${lead}"  .`,
    });

    await clientJob.save();
    // await redisClient.del('all_jobs');


    
     if (req.user?.user?.name !== clientJob?.job?.jobHolder) {
          const notiUser = await userModel
            .findOne({ name: clientJob?.job?.jobHolder })
            .select("_id");
          if (notiUser) {
            emitJobUpdate(true, { userId: notiUser._id, updated_job: null });
          }
        }



    res.status(200).send({
      success: true,
      message: "Lead user updated successfully!",
      clientJob: clientJob,
    });

    // Add Activity Log
    const user = req.user.user;
    if (clientJob) {
      activityModel.create({
        user: user._id,
        action: `${user.name.trim()} is update a Job Lead.`,
        entity: "Jobs",
        details: `Job Details:
          - Company Name: ${clientJob.companyName}
          - Job Client: ${clientJob.clientName || "No client provided"}
          - Created At: ${currentDateTime}`,
      });
    }
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "Error in update job lead !",
      error: error,
    });
  }
};

// Update Job Holder
export const updateJobHolder = async (req, res) => {
  try {
    const jobId = req.params.id;
    const { jobHolder } = req.body;

     
    if (!jobHolder) {
      return res.status(400).send({
        success: false,
        message: "Job Holder is required!",
      });
    }

    if (!jobId) {
      return res.status(400).send({
        success: false,
        message: "Job id is required!",
      });
    }


    
    // Fetch the job first to get the old fee
    const clientJobBeforeUpdate = await jobsModel.findById(jobId);

    if (!clientJobBeforeUpdate) {
      // Handle case where job is not found
      return res.status(404).json({ message: "Job not found." });
    }

    const oldJobHolder = clientJobBeforeUpdate.job.jobHolder;

    const clientJob = await jobsModel.findByIdAndUpdate(
      { _id: jobId },
      { $set: { "job.jobHolder": jobHolder } },
      { new: true }
    );

    // Push activity to activities array
    clientJob.activities.push({
      user: req.user.user._id,
      activity: `${req.user.user.name} has updated job assign from "${oldJobHolder ? oldJobHolder : "empty"}" to "${jobHolder}".`,
    });

    await clientJob.save();
    // await redisClient.del('all_jobs');

 
    await trackUserUsageByName(req, jobHolder, "job")


     if (req.user?.user?.name !== clientJob?.job?.jobHolder) {
          const notiUser = await userModel.findOne({ name: clientJob?.job?.jobHolder }).select("_id");

          if (notiUser) {
            

            const payload = {
                title: "New Job Assigned",
                redirectLink: "/job-planning",
                description: `${req.user.user.name} assign a new job of "${clientJob.job.jobName}"`,
                taskId: `${clientJob._id}`,
                userId: notiUser._id,
                type: "job_assigned",
                entityType: "job",
              }

              scheduleNotification(true, payload)

              emitJobUpdate(true, { userId: notiUser._id, updated_job: null });

          }
        }









    // Add Activity Log
    if (clientJob) {
      const currectUser = req.user.user;
      activityModel.create({
        user: currectUser._id,
        action: `${currectUser.name.trim()} is update a Job Assign.`,
        entity: "Jobs",
        details: `Job Details:
             - Company Name: ${clientJob.companyName}
             - Job Client: ${clientJob.clientName || "No client provided"}
             - Created At: ${currentDateTime}`,
      });
    }





    res.status(200).send({
      success: true,
      message: "Job holder updated successfully!",
      clientJob: clientJob,
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "Error in update job holder !",
      error: error,
    });
  }
};








// Update Client Lead
export const updateLeadUser = async (req, res) => {
  try {
    const jobId = req.params.id;
    const { leadUser } = req.body;
    if (!leadUser) {
      return res.status(400).send({
        success: false,
        message: "Lead user is required!",
      });
    }

    if (!jobId) {
      return res.status(400).send({
        success: false,
        message: "Job id is required!",
      });
    }

    // Fetch the job first to get the old fee
    const clientJobBeforeUpdate = await jobsModel.findById(jobId);

    if (!clientJobBeforeUpdate) {
      // Handle case where job is not found
      return res.status(404).json({ message: "Job not found." });
    }

    const oldLeadUser = clientJobBeforeUpdate?.job?.leadUser || "empty";

    const clientJob = await jobsModel.findByIdAndUpdate(
      { _id: jobId },
      { $set: { "job.leadUser": leadUser } },
      { new: true }
    );

    // Push activity to activities array
    clientJob.activities.push({
      user: req.user.user._id,
      activity: `${req.user.user.name} has updated job owner from "${oldLeadUser ? oldLeadUser : "empty"}" to "${leadUser}"  .`,
    });

    await clientJob.save();
    // await redisClient.del('all_jobs');


    
     if (req.user?.user?.name !== clientJob?.job?.jobHolder) {
          const notiUser = await userModel
            .findOne({ name: clientJob?.job?.jobHolder })
            .select("_id");
          if (notiUser) {
            emitJobUpdate(true, { userId: notiUser._id, updated_job: null });
          }
        }



    res.status(200).send({
      success: true,
      message: "Lead user updated successfully!",
      clientJob: clientJob,
    });

    // Add Activity Log
    const user = req.user.user;
    if (clientJob) {
      activityModel.create({
        user: user._id,
        action: `${user.name.trim()} is update a Job Lead.`,
        entity: "Jobs",
        details: `Job Details:
          - Company Name: ${clientJob.companyName}
          - Job Client: ${clientJob.clientName || "No client provided"}
          - Created At: ${currentDateTime}`,
      });
    }
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "Error in update job lead !",
      error: error,
    });
  }
};
















// Delete Client Jobs
export const deleteClientJob = async (req, res) => {
  try {
    const jobId = req.params.id;

    if (!jobId) {
      return res.status(400).send({
        success: false,
        message: "Job id is required!",
      });
    }

    const clientJob = await jobsModel.findById({ _id: jobId });

    if (!clientJob) {
      return res.status(400).send({
        success: false,
        message: "Job not found!",
      });
    }

    // Add Activity Log
    const currectUser = req.user.user;
    if (clientJob) {
      activityModel.create({
        user: currectUser._id,
        action: `${currectUser.name.trim()} delete a job.`,
        entity: "Jobs",
        details: `Job Details:
              - Company Name: ${clientJob.companyName || "No company provided"}
              - Job Client: ${clientJob.clientName || "No client provided"}
              - Created At: ${currentDateTime}`,
      });
    }

     await jobsModel.findByIdAndDelete({
      _id: clientJob._id,
    });
    // await redisClient.del('all_jobs');




         if (req.user?.user?.name !== clientJob?.job?.jobHolder) {
          const notiUser = await userModel
            .findOne({ name: clientJob?.job?.jobHolder })
            .select("_id");
          if (notiUser) {
            emitJobUpdate(true, { userId: notiUser._id, updated_job: null });
          }
        }






    res.status(200).send({
      success: true,
      message: "Job delete successfully!",
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "Error in delete job!",
      error: error,
    });
  }
};

// Get Single Client Job
export const singleClientJob = async (req, res) => {
  try {
    const jobId = req.params.id;

    if (!jobId) {
      return res.status(400).send({
        success: false,
        message: "Job id is required!",
      });
    }

    // 1. We always exclude comments.
    // Note: We DO NOT exclude email and phone here because we need them on the server 
    // to generate the masked/blurred versions for non-admins.
    let selectString = "-comments";

    // console.log("HAS PERMISSSON", hasPermission(req, "Jobs", "Edit"));


    // if(!isAdmin(req) && !hasPermission(req, "Jobs", "Edit")) {
    //   selectString += " -email -phone"
    // }

    const clientJob = await jobsModel
      .findById(jobId) // findById accepts the string ID directly
      .populate({ path: "activities.user", select: "name avatar" })
      .populate({ path: "quality_Check.user", select: "name" })
      .select(selectString)
      .lean();

    if (!clientJob) {
      return res.status(404).send({
        success: false,
        message: "Job not found!",
      });
    }

    // 2. Convert to a plain JavaScript object so we can modify its properties
    const jobResponse = clientJob;

    // 3. Check permissions and apply masking if the user is not an Admin
    // if (!isAdmin(req)) {
    //   if (jobResponse.email) {
    //     jobResponse.email = maskEmail(jobResponse.email);
    //   }
    //   if (jobResponse.phone) {
    //     jobResponse.phone = maskPhone(jobResponse.phone);
    //   }
    // }

    // 4. Return the cleaned data
    return res.status(200).send({
      success: true,
      clientJob: jobResponse,
    });

  } catch (error) {
    console.error("Error in get single job:", error);
    return res.status(500).send({
      success: false,
      message: "Error in get single job!",
      error: error.message, // Send error.message instead of raw error object to prevent leaks
    });
  }
};

// Get Client with all jobs
export const getClientWithJobs = async (req, res) => {
  try {
    const { companyName } = req.query;

    if (!companyName) {
      return res.status(400).send({
        success: false,
        message: "Company Name is required!",
      });
    }

    const clientJobs = await jobsModel
      .find({ companyName: companyName, status: { $ne: "completed" } })
      .select("job");

 

    if (!clientJobs) {
      return res.status(400).send({
        success: false,
        message: "Job not found!",
      });
    } else {
      res.status(200).send({
        success: true,
        clientJobs: clientJobs,
      });
    }
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "Error in get single job!",
      error: error,
    });
  }
};

// Update Client Jobs
export const updateClientJob2 = async (req, res) => {
  try {
    const {
      clientName,
      regNumber,
      companyName,
      email,
      phone,
      totalHours,
      currentDate,
      source,
      clientType,
      partner,
      country,
      fee,
      ctLogin,
      pyeLogin,
      trLogin,
      vatLogin,
      authCode,
      ctPassword,
      pyePassword,
      trPassword,
      vatPassword,
      utr,
      personalCode,
      isActive,
      clientPaidFee,
      jobs,
    } = req.body;

    // Validation
    if (!clientName) {
      return res.status(400).send({
        success: false,
        message: "Client name is required!",
      });
    }
    if (!companyName) {
      return res.status(400).send({
        success: false,
        message: "Company name is required!",
      });
    }
    if (!jobs || jobs.length === 0) {
      return res.status(400).send({
        success: false,
        message: "At least one job is required!",
      });
    }

 

    for (const jobData of jobs) {
      if (jobData.clientId) {
       const clientJob = await jobsModel.findByIdAndUpdate(
          jobData.clientId,
          {
            clientName,
            regNumber,
            companyName,
            email,
            phone,
            totalHours,
            currentDate,
            source,
            clientType,
            partner,
            country,
            fee: jobData?.fee || "",
            ctLogin,
            pyeLogin,
            trLogin,
            vatLogin,
            ctPassword,
            pyePassword,
            trPassword,
            vatPassword,
            authCode,
            utr,
            personalCode,
            isActive,
            clientPaidFee: clientPaidFee || "0",
            job: jobData,
          },
          { new: true }
        );


            // Push activity to activities array
        // clientJob.activities.push({
        //   user: req.user.user._id,
        //   activity: `${req.user.user.name} has updated job owner from "${oldLead ? oldLead : "empty"}" to "${lead}"  .`,
        // });


      } else {
        await jobsModel.create({
          clientName,
          regNumber,
          companyName,
          email,
          phone,
          totalHours,
          currentDate,
          source,
          clientType,
          partner,
          country,
          fee: jobData?.fee || "",
          ctLogin,
          pyeLogin,
          trLogin,
          vatLogin,
          ctPassword,
          pyePassword,
          trPassword,
          vatPassword,
          authCode,
          utr,
          personalCode,
          isActive,
          clientPaidFee: clientPaidFee || "0",
          job: jobData,
        });
      }
    }


    // await redisClient.del('all_jobs');
    res.status(200).send({
      success: true,
      message: "Client job(s) updated successfully!",
    });

    // Add Activity Log
    const currectUser = req.user.user;

    activityModel.create({
      user: currectUser._id,
      action: `${currectUser.name.trim()} update a job.`,
      entity: "Jobs",
      details: `Job Details:
              - Company Name: ${companyName || "No company provided"}
              - Job Client: ${clientName || "No client provided"}
              - Created At: ${currentDateTime}`,
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "Error in updating client job(s)!",
      error: error.message,
    });
  }
};








 






// Update Jobs Year_end || jobDeadline || currentDate Date
export const updateDates = async (req, res) => {
  try {
    const jobId = req.params.id;
    const { yearEnd, jobDeadline, workDeadline, currentDate } = req.body;

    const formatDate = (date) => {
      const options = { day: "2-digit", month: "short", year: "numeric" };
      return new Intl.DateTimeFormat("en-GB", options).format(new Date(date));
    };

    if (!jobId) {
      return res.status(400).send({
        success: false,
        message: "Job id is required!",
      });
    }


      // Fetch the job first to get the old fee
    const clientJobBeforeUpdate = await jobsModel.findById(jobId);

    if (!clientJobBeforeUpdate) {
      // Handle case where job is not found
      return res.status(404).json({ message: "Job not found." });
    }

    const {yearEnd: oldYearEnd, jobDeadline: oldJobDeadline, workDeadline: oldWorkDeadline, } = clientJobBeforeUpdate.job;
    const oldCurrentDate = clientJobBeforeUpdate.currentDate;



    let clientJob;

    if (yearEnd) {
      clientJob = await jobsModel.findByIdAndUpdate(
        { _id: jobId },
        { $set: { "job.yearEnd": yearEnd } },
        { new: true }
      );

      // Push activity to activities array
      clientJob.activities.push({
        user: req.user.user._id,
        activity: `${
          req.user.user.name
        } has updated Year-End from "${formatDate(oldYearEnd)}" to "${formatDate(yearEnd)}" .`,
      });
    }
    if (jobDeadline) {
      clientJob = await jobsModel.findByIdAndUpdate(
        { _id: jobId },
        { $set: { "job.jobDeadline": jobDeadline } },
        { new: true }
      );

      // Push activity to activities array
      clientJob.activities.push({
        user: req.user.user._id,
        activity: `${
          req.user.user.name
        } has updated Job-Deadline from "${formatDate(oldJobDeadline)}" to "${formatDate(jobDeadline)}".`,
      });
    }
    if (workDeadline) {
      clientJob = await jobsModel.findByIdAndUpdate(
        { _id: jobId },
        { $set: { "job.workDeadline": workDeadline } },
        { new: true }
      );

      // Push activity to activities array
      clientJob.activities.push({
        user: req.user.user._id,
        activity: `${
          req.user.user.name
        } has updated Job-Date from "${formatDate(oldWorkDeadline)}" to "${formatDate(workDeadline)}".`,
      });
    }

    if (currentDate) {
      clientJob = await jobsModel.findByIdAndUpdate(
        { _id: jobId },
        { $set: { currentDate: currentDate } },
        { new: true }
      );

      // Push activity to activities array
      clientJob.activities.push({
        user: req.user.user._id,
        activity: `${
          req.user.user.name
        } has updated Signup-Date from "${formatDate(oldCurrentDate)}" to "${formatDate(currentDate)}".`,
      });
    }

    await clientJob.save();

    const populatedClientJob = await jobsModel.findById(jobId).populate("data");

     
    if (req.user?.user?.name !== populatedClientJob?.job?.jobHolder) {
      const notiUser = await userModel
        .findOne({ name: populatedClientJob?.job?.jobHolder })
        .select("_id");
      if (notiUser) {
        emitJobUpdate(true, { userId: notiUser._id, updated_job: null });
      }
    }

    // console.log("Populated Client Job:", populatedClientJob);
    // console.log("Non populated Client Job:", clientJob);

    // await redisClient.del('all_jobs');
    res.status(200).send({
      success: true,
      message: "Date updated successfully!",
      clientJob: populatedClientJob,
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "Error in Yearend date !",
      error: error,
    });
  }
};

// Get Single Client Comments
export const singleClientComments = async (req, res) => {
  try {
    const jobId = req.params.id;

    if (!jobId) {
      return res.status(400).send({
        success: false,
        message: "Job id is required!",
      });
    }

    const clientComments = await jobsModel
      .findById({ _id: jobId })
      .select("comments");

    res.status(200).send({
      success: true,
      comments: clientComments,
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "Error in get single job!",
      error: error,
    });
  }
};

// Get Only Status (Completed) Jobs
export const getClientJobs = async (req, res) => {
  try {
    const clients = await jobsModel.find({ status: "completed" });

    res.status(200).send({
      success: true,
      message: "All client jobs whose status is completed!",
      clients: clients,
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "Error while get all job!",
      error: error,
    });
  }
};

// Get Only Status (Inactive) Jobs
export const getInactiveClientJobs = async (req, res) => {
  try {
    const clients = await jobsModel.find({ "job.jobStatus": "Inactive" });

    res.status(200).send({
      success: true,
      message: "All client jobs whose status is Inactive!",
      clients: clients,
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "Error while get all job!",
      error: error,
    });
  }
};





























































// Dublicate Job
// export const createDublicateJob = async (req, res) => {
//   try {
//     const {
//       _id,
//       clientName,
//       regNumber,
//       companyName,
//       email,
//       totalHours,
//       currentDate,
//       source,
//       clientType,
//       country,
//       fee,
//       ctLogin,
//       pyeLogin,
//       trLogin,
//       vatLogin,
//       authCode,
//       utr,
//       isActive,
//       totalTime,
//       comments,
//       job,
//       activities,
//     } = req.body;

//     // Check for required fields
//     if (!clientName) {
//       return res.status(400).send({
//         success: false,
//         message: "Client name is required!",
//       });
//     }
//     if (!companyName) {
//       return res.status(400).send({
//         success: false,
//         message: "Company name is required!",
//       });
//     }


//     const newActivities = [...activities];

//   newActivities.push({
//         user: req.user.user._id,
//         activity: `${req.user.user.name} has completed this job!`,
//       });



//     const clientJob = await jobsModel.create({
//       clientName,
//       regNumber,
//       companyName,
//       email,
//       totalHours,
//       currentDate,
//       source,
//       clientType,
//       country,
//       fee,
//       ctLogin,
//       pyeLogin,
//       trLogin,
//       vatLogin,
//       authCode,
//       utr,
//       isActive,
//       status: "completed",
//       totalTime,
//       comments,
//       job,
//       activities: newActivities,
//     });

//     const isExisting = await jobsModel.findById({ _id: _id });

//     let yearEnd = new Date(isExisting.job.yearEnd);
//     let jobDeadline = new Date(isExisting.job.jobDeadline);
//     let workDeadline = new Date(isExisting.job.workDeadline);

//     if (
//       isExisting.job.jobName === "Bookkeeping" ||
//       isExisting.job.jobName === "Payroll"
//     ) {
//       // Add 1 month
//       yearEnd.setMonth(yearEnd.getMonth() + 1);
//       // Add 15 days if Bookkeeping, 5 days if Payroll
//       if (isExisting.job.jobName === "Bookkeeping") {
//         jobDeadline.setDate(jobDeadline.getDate() + 15);
//       } else if (isExisting.job.jobName === "Payroll") {
//         jobDeadline.setDate(jobDeadline.getDate() + 5);
//       }
//       workDeadline.setMonth(workDeadline.getMonth() + 1); // Add 1 month
//     } else if (isExisting.job.jobName === "Vat Return") {
//       // Add 3 months
//       yearEnd.setMonth(yearEnd.getMonth() + 3);
//       jobDeadline.setDate(jobDeadline.getDate() + 37); // Add 37 days
//       workDeadline.setMonth(workDeadline.getMonth() + 3); // Add 3 months
//     } else {
//       // Add 12 months (1 year)
//       yearEnd.setMonth(yearEnd.getMonth() + 12);



       
//       // Specific adjustments for different job names
//       if (isExisting.job.jobName.trim() === "Personal Tax") {
//         jobDeadline.setDate(jobDeadline.getDate() + 301); // Add 301 days
//         // jobDeadline.setFullYear(jobDeadline.getFullYear() + 1);
//       } else if (isExisting.job.jobName.trim() === "Accounts") {
//         jobDeadline.setMonth(jobDeadline.getMonth() + 12); // Add 12 months
//       } else if (isExisting.job.jobName.trim() === "Company Sec") {
//         jobDeadline.setMonth(jobDeadline.getMonth() + 12); // Add 1 year (12 months)
//       } else if (isExisting.job.jobName.trim() === "Address") {
//         // Subtract 1 month from yearEnd for jobDeadline and workDeadline
//         jobDeadline.setMonth(yearEnd.getMonth() - 1);
//         workDeadline.setMonth(yearEnd.getMonth() - 1);
//       } else {
//         // Default case for other job names: add 12 months to jobDeadline and workDeadline
//         jobDeadline.setMonth(jobDeadline.getMonth() + 12);
//         workDeadline.setMonth(workDeadline.getMonth() + 12);
//       }
//     }

//     // Update the job document with the new dates
//     isExisting.job.yearEnd = yearEnd;
//     isExisting.job.jobDeadline = jobDeadline;
//     isExisting.job.workDeadline = workDeadline;
//     isExisting.totalTime = "0s";

//     // console.log("Y,", yearEnd, "J,", jobDeadline, "W,", workDeadline);

//     await isExisting.save();

//     // Add Activity Log
//     const currectUser = req.user.user;
//     if (clientJob) {
//       activityModel.create({
//         user: currectUser._id,
//         action: `${currectUser.name.trim()} complete a job.`,
//         entity: "Jobs",
//         details: `Job Details:
//                  - Company Name: ${
//                    clientJob.companyName || "No company provided"
//                  }
//                  - Job Client: ${clientJob.clientName || "No client provided"}
//                  - Created At: ${currentDateTime}`,
//       });
//     }



//     if (req.user?.user?.name !== clientJob?.job?.jobHolder) {
//         const notiUser = await userModel
//           .findOne({ name: clientJob?.job?.jobHolder })
//           .select("_id");
//         if (notiUser) {
//           emitJobUpdate(true, { userId: notiUser._id, updated_job: null });
//         }
//       }
//     // await redisClient.del('all_jobs');
//     return res.status(200).send({
//       success: true,
//       message: "status completed!",
//       jobs: clientJob,
//     });
//   } catch (error) {
//     console.error(error);
//     res.status(500).send({
//       success: false,
//       message: "Error while complete job!",
//       error: error.message,
//     });
//   }
// };











// ---------- controller ----------

// Dublicate Job
export const createDublicateJob = async (req, res) => {
  try {
    const { _id } = req.body;
    const currentUser = req.user.user;

    if (!_id) {
      return res.status(400).send({
        success: false,
        message: "Job id is required!",
      });
    }

    const existing = await jobsModel.findById(_id);
    if (!existing) {
      return res.status(404).send({
        success: false,
        message: "Job not found!",
      });
    }

    // 1. Work out the new dates first, so a failure here doesn't leave an orphan copy
    const nextDates = getNextJobDates(existing.job);

    // 2. Create the completed copy (old dates, + "completed" activity)
    const completedJob = await jobsModel.create(
      buildCompletedCopy(existing, currentUser)
    );

    // 3. Roll the original job forward + add its own activity
    existing.job.yearEnd = nextDates.yearEnd;
    existing.job.jobDeadline = nextDates.jobDeadline;
    existing.job.workDeadline = nextDates.workDeadline;
    existing.totalTime = "0s";
    existing.activities.push({
      user: currentUser._id,
      activity: `${currentUser.name} has completed this job and moved it to the next cycle.`,
    });
    await existing.save();

    // 4. Activity log
    activityModel
      .create({
        user: currentUser._id,
        action: `${currentUser.name.trim()} complete a job.`,
        entity: "Jobs",
        details: `Job Details:
                 - Company Name: ${completedJob.companyName || "No company provided"}
                 - Job Client: ${completedJob.clientName || "No client provided"}
                 - Created At: ${currentDateTime}`,
      })
      .catch(console.error);

    // 5. Notify job holder
    if (currentUser.name !== completedJob.job?.jobHolder) {
      const notiUser = await userModel
        .findOne({ name: completedJob.job?.jobHolder })
        .select("_id");

      if (notiUser) {
        emitJobUpdate(true, { userId: notiUser._id, updated_job: null });
      }
    }

    return res.status(200).send({
      success: true,
      message: "status completed!",
      jobs: completedJob,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).send({
      success: false,
      message: "Error while complete job!",
      error: error.message,
    });
  }
};







































// Update Client_Job Complete Status
export const updateClientStatus = async (req, res) => {
  try {
    const jobId = req.params.id;

    if (!jobId) {
      return res.status(400).send({
        success: false,
        message: "Job id is required!",
      });
    }

    const clientJob = await jobsModel.findByIdAndUpdate(
      { _id: jobId },
      { $set: { status: "process" } },
      { new: true }
    );

    // Push activity to activities array
    clientJob.activities.push({
      user: req.user.user._id,
      activity: `${req.user.user.name} has update this job status completed to "progress".`,
    });

    await clientJob.save();

        if (req.user?.user?.name !== clientJob?.job?.jobHolder) {
        const notiUser = await userModel
          .findOne({ name: clientJob?.job?.jobHolder })
          .select("_id");
        if (notiUser) {
          emitJobUpdate(true, { userId: notiUser._id, updated_job: null });
        }
      }

    // await redisClient.del('all_jobs');
    res.status(200).send({
      success: true,
      message: "Client Job status updated successfully!",
      clientJob: clientJob,
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "Error in update job status !",
      error: error,
    });
  }
};

// Function to parse Excel/CSV data
const parseData = (buffer) => {
  const workbook = XLSX.read(buffer, { type: "buffer" });
  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  return XLSX.utils.sheet_to_json(sheet);
};

// Controller to handle file upload
export const importData = async (req, res) => {
  try {
    const file = req.file;
    if (!file) {
      return res.status(400).send("No file uploaded.");
    }

    const data = parseData(file.buffer);

    const clients = data.map((job) => ({
      clientName: job.clientName || "",
      regNumber: job.regNumber || "",
      companyName: job.companyName || "",
      email: job.email || "",
      totalHours: job.totalHours || "",
      currentDate: job.currentDate ? new Date(job.currentDate) : null,
      source: job.source || "",
      clientType: job.clientType || "",
      country: job.country || "",
      fee: job.fee || "",
      ctLogin: job.ctLogin || "",
      pyeLogin: job.pyeLogin || "",
      trLogin: job.trLogin || "",
      vatLogin: job.vatLogin || "",
      authCode: job.authCode || "",
      utr: job.utr || "",
      job: {
        jobName: job.jobName || "",
        yearEnd: job.yearEnd ? new Date(job.yearEnd) : null,
        jobDeadline: job.jobDeadline ? new Date(job.jobDeadline) : null,
        workDeadline: job.workDeadline ? new Date(job.workDeadline) : null,
        hours: job.jhours || "",
        fee: job.jfee || "",
        jobStatus: job.jobStatus || "",
        lead: job.lead || "",
        jobHolder: job.jobHolder || "",
      },
    }));

    await jobsModel.insertMany(clients);

    // await redisClient.del('all_jobs');
    res.status(200).send({
      success: true,
      message: "Data imported successfully!",
    });
  } catch (error) {
    console.error("Error importing data:", error);
    res.status(500).send("An error occurred while importing data.");
  }
};

// Adding Label in Jobs
export const addlabel = async (req, res) => {
  try {
    const jobId = req.params.id;
    const { name, color } = req.body;

    const job = await jobsModel.findById(jobId);

    if (!job) {
      return res.status(400).send({
        success: false,
        message: "Job not found!",
      });
    }

     // Fetch the job first to get the old fee
    const clientJobBeforeUpdate = await jobsModel.findById(jobId);

    if (!clientJobBeforeUpdate) {
      // Handle case where job is not found
      return res.status(404).json({ message: "Job not found." });
    }

    const oldLabelName = clientJobBeforeUpdate?.label?.name || "";


    const updateJob = await jobsModel.findByIdAndUpdate(
      { _id: job._id },
      { "label.name": name, "label.color": color },
      { new: true }
    );

    // Push activity to activities array
    updateJob.activities.push({
      user: req.user.user._id,
      activity: !oldLabelName ? `${req.user.user.name} added label "${name}" in this job.` : `${req.user.user.name} updated label from "${oldLabelName}" to "${name}".`,
    });

    await updateJob.save();

    const populatedJob = await jobsModel .findById(jobId).populate("data");

    // await redisClient.del('all_jobs');

        if (req.user?.user?.name !== updateJob?.job?.jobHolder) {
        const notiUser = await userModel
          .findOne({ name: updateJob?.job?.jobHolder })
          .select("_id");
        if (notiUser) {
          emitJobUpdate(true, { userId: notiUser._id, updated_job: null });
        }
      }


    res.status(200).send({
      success: true,
      message: "Label added!",
      job: populatedJob,
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "Error in add job label!",
      error: error,
    });
  }
};

// Create Subtask
export const createSubTask = async (req, res) => {
  try {
    const jobId = req.params.id;
    const { subTask } = req.body;
    if (!jobId) {
      return res.status(400).send({
        success: false,
        message: "Job Id is required!",
      });
    }
    if (!subTask) {
      return res.status(400).send({
        success: false,
        message: "Subtask is required!",
      });
    }

    const job = await jobsModel.findById(jobId);
    
    // .populate({ path: "activities.user", select: "name avatar" })
    //   .populate({ path: "quality_Check.user", select: "name" });;

    if (!job) {
      return res.status(400).send({
        success: false,
        message: "Job not found!",
      });
    }

    job.subtasks.push({ subTask: subTask });

    // Push activity to activities array
    job.activities.push({
      user: req.user.user._id,
      activity: `${req.user.user.name} added subtask "${subTask}" in job.`,
    });

    await job.save();


    if (req.user?.user?.name !== job?.job?.jobHolder) {
        const notiUser = await userModel
          .findOne({ name: job?.job?.jobHolder })
          .select("_id");
        if (notiUser) {
          emitJobUpdate(true, { userId: notiUser._id, updated_job: null });
        }
      }
    // await redisClient.del('all_jobs');
    res.status(200).send({
      success: true,
      message: "Subtask added successfully!",
      job: job,
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      messsage: "Error in create subtask!",
      error: error,
    });
  }
};

// Update SubTask Status
export const updateSubTaskStaus = async (req, res) => {
  try {
    const jobId = req.params.id;

    const { subTaskId } = req.body;
    if (!jobId) {
      return res.status(400).send({
        success: false,
        message: "Job Id is required!",
      });
    }
    if (!subTaskId) {
      return res.status(400).send({
        success: false,
        message: "Subtask id is required!",
      });
    }

    const job = await jobsModel.findById(jobId);

    if (!job) {
      return res.status(400).send({
        success: false,
        message: "Job not found!",
      });
    }

    const subtaskIndex = job.subtasks.findIndex(
      (item) => item._id.toString() === subTaskId
    );
    if (subtaskIndex === -1) {
      return res.status(400).send({
        success: false,
        message: "Subtask not found!",
      });
    }

    job.subtasks[subtaskIndex].status =
      job.subtasks[subtaskIndex].status === "process" ? "complete" : "process";

      // Push activity to activities array
    job.activities.push({
      user: req.user.user._id,
      activity: `${req.user.user.name} updated the subtask "${job.subtasks[subtaskIndex].subTask}" status from "${job.subtasks[subtaskIndex].status === "process" ? "complete" : "process"}" to "${job.subtasks[subtaskIndex].status}".`,
    });




    await job.save();


            if (req.user?.user?.name !== job?.job?.jobHolder) {
        const notiUser = await userModel
          .findOne({ name: job?.job?.jobHolder })
          .select("_id");
        if (notiUser) {
          emitJobUpdate(true, { userId: notiUser._id, updated_job: null });
        }
      }
    // await redisClient.del('all_jobs');
    res.status(200).send({
      success: true,
      message: "Subtask status updated!",
      job: job,
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      messsage: "Error in update subtask!",
      error: error,
    });
  }
};

// Delete Subtask
export const deleteSubTask = async (req, res) => {
  try {
    const { jobId, subTaskId } = req.params;

    if (!jobId) {
      return res.status(400).send({
        success: false,
        message: "Job Id is required!",
      });
    }
    if (!subTaskId) {
      return res.status(400).send({
        success: false,
        message: "Subtask id is required!",
      });
    }

    const job = await jobsModel.findById(jobId);

    if (!job) {
      return res.status(400).send({
        success: false,
        message: "Job not found!",
      });
    }

    const subtaskIndex = job.subtasks.findIndex(
      (subtask) => subtask._id.toString() === subTaskId
    );

    // If the subtask is not found
    if (subtaskIndex === -1) {
      return res.status(400).send({
        success: false,
        message: "Subtask not found!",
      });
    }

     const toBeDeletedSubtask = job.subtasks[subtaskIndex].subTask;

    job.subtasks.splice(subtaskIndex, 1);

    // Push activity to activities array
    job.activities.push({
      user: req.user.user._id,
      activity: `${req.user.user.name} has deleted subtask in this job. Deleted subtask: ${toBeDeletedSubtask}`,
    });

    await job.save();


    if (req.user?.user?.name !== job?.job?.jobHolder) {
      const notiUser = await userModel
        .findOne({ name: job?.job?.jobHolder })
        .select("_id");
      if (notiUser) {
        emitJobUpdate(true, { userId: notiUser._id, updated_job: null });
      }
    }


    // await redisClient.del('all_jobs');
    res.status(200).send({
      success: true,
      message: "Subtask deleted!",
      job: job,
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      messsage: "Error in delete subtask!",
      error: error,
    });
  }
};

// Add data Label
export const addDatalabel = async (req, res) => {
  try {
    const jobId = req.params.id;
    const { labelId } = req.body;

    const label = await labelModel.findById(labelId);

    const job = await jobsModel.findById(jobId).populate("data");

 

    if (!job) {
      return res.status(400).send({
        success: false,
        message: "Job not found!",
      });
    }

    const oldLabelName = job.data ? job.data.name : "";

    const updateJob = await jobsModel.findByIdAndUpdate(
      { _id: job._id },
      { data: label._id },
      { new: true }
    );

    // Push activity to activities array
    updateJob.activities.push({
      user: req.user.user._id,
      activity: oldLabelName ? `${req.user.user.name} has updated CC Person from "${oldLabelName}" to "${label?.name}".` : `${req.user.user.name} has update CC Person & add "${label?.name}" in this job.`,
    });

    await updateJob.save();

    if (req.user?.user?.name !== updateJob?.job?.jobHolder) {
  const notiUser = await userModel
    .findOne({ name: updateJob?.job?.jobHolder })
    .select("_id");
  if (notiUser) {
    emitJobUpdate(true, { userId: notiUser._id, updated_job: null });
  }
}

    // await redisClient.del('all_jobs');
    res.status(200).send({
      success: true,
      message: "Data Label added!",
      job: updateJob,
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "Error in add job label!",
      error: error,
    });
  }
};

// Update Time
export const updateTime = async (req, res) => {
  try {
    const jobId = req.params.id;
    const { totalTime } = req.body;

    if (!jobId) {
      return res.status(400).send({
        success: false,
        message: "Job id is required!",
      });
    }

    const clientJob = await jobsModel.findByIdAndUpdate(
      { _id: jobId },
      { totalTime: totalTime },
      { new: true }
    );


    if (req.user?.user?.name !== clientJob?.job?.jobHolder) {
      const notiUser = await userModel
        .findOne({ name: clientJob?.job?.jobHolder })
        .select("_id");
      if (notiUser) {
        emitJobUpdate(true, { userId: notiUser._id, updated_job: null });
      }
    }
    
    // await redisClient.del('all_jobs');
    await res.status(200).send({
      success: true,
      message: "Time update successfully!",
      clientJob: clientJob,
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "Error in update total time!",
      error: error,
    });
  }
};

// Update Bulk Jobs
export const updateBulkJob = async (req, res) => {
  try {
    const {
      rowSelection,
      jobHolder,
      lead,
      yearEnd,
      jobDeadline,
      currentDate,
      jobState,
      label,
      dataLabelId,
      source,
      fee,
      totalHours,
      activeClient,
      qualities,
      clientType,
      leadUser,
    } = req.body;

 

    if (
      !rowSelection ||
      !Array.isArray(rowSelection) ||
      rowSelection.length === 0
    ) {
      return res.status(400).send({
        success: false,
        message: "No jobs selected for update.",
      });
    }

    // Handle label update
    let currentLabel = { name: "", color: "" };
    if (label) {
      const islabel = await labelModel.findById({ _id: label });

      currentLabel.name = islabel.name;
      currentLabel.color = islabel.color;
    }

    let updateData = {};
    if (jobHolder) updateData["job.jobHolder"] = jobHolder;
    if (lead) updateData["job.lead"] = lead;
    if (leadUser) updateData["job.leadUser"] = leadUser;
    if (yearEnd) updateData["job.yearEnd"] = yearEnd;
    if (jobDeadline) updateData["job.jobDeadline"] = jobDeadline;
    if (currentDate) updateData.currentDate = currentDate;
    if (jobState) updateData["job.jobStatus"] = jobState;
    if (dataLabelId) updateData.data = dataLabelId;
    if (label) updateData.label = currentLabel;
    if (source) updateData.source = source;
    if (clientType) updateData.clientType = clientType;
    if (fee) updateData.fee = fee;
    if (totalHours) updateData.totalHours = totalHours;
    if (activeClient) updateData.activeClient = activeClient;

    const updatedJobs = await jobsModel.updateMany(
      {
        _id: { $in: rowSelection },
      },
      { $set: updateData },
      { multi: true }
    );

    // Add qualities to quality_Check
    if (qualities && Array.isArray(qualities)) {
      for (const quality of qualities) {
        const job = await jobsModel.findOne({ _id: { $in: rowSelection } });
        const currentOrder = job ? job.quality_Check.length : 0;

        await jobsModel.updateMany(
          { _id: { $in: rowSelection } },
          {
            $push: {
              quality_Check: {
                subTask: quality,
                status: "process",
                order: currentOrder,
              },
            },
          }
        );
      }
    }

    // Check if any jobs were updated
    if (updatedJobs.modifiedCount === 0) {
      return res.status(404).send({
        success: false,
        message: "No jobs were updated.",
      });
    }

    // await redisClient.del('all_jobs');
    res.status(200).send({
      success: true,
      message: "Jobs updated successfully!",
      updatedJobs,
    });

    // Add Activity Log
    const currectUser = req.user.user;
    if (updatedJobs) {
      activityModel.create({
        user: currectUser._id,
        action: `${currectUser.name.trim()} update bulk jobs.`,
        entity: "Jobs",
        details: `Job Details:
                   - Created At: ${currentDateTime}`,
      });
    }
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "Error in update bulk jobs !",
      error: error,
    });
  }
};

// Workflow Page
export const getWorkflowClients = async (req, res) => {
  try {
    const clients = await jobsModel
      .find({
        status: { $ne: "completed" },
        "job.jobStatus": { $ne: "Inactive" },
      })
      .select(
        "clientName companyName regNumber fee totalTime totalHours job.yearEnd job.jobDeadline job.workDeadline job.jobName job.lead job.jobStatus job.lead job.jobHolder job.jobHolder source clientType partner activeClient createdAt currentDate label source data activeClient"
      )
      .populate("data");

    const uniqueClients = await jobsModel.aggregate([
      {
        $match: { status: { $ne: "completed" } },
      },
      {
        $group: {
          _id: "$companyName",
          clientName: { $first: "$clientName" },
          id: { $first: "$_id" },
          fee: { $first: "$fee" },
          totalHours: { $first: "$totalHours" },
          jobName: { $first: "$job.jobName" },
          lead: { $first: "$job.lead" },
          jobHolder: { $first: "$job.jobHolder" },
          source: { $first: "$source" },
          clientType: { $first: "$clientType" },
          partner: { $first: "$partner" },
          createdAt: { $first: "$createdAt" },
          currentDate: { $first: "$currentDate" },
          activeClient: { $first: "$activeClient" },
        },
      },
      {
        $project: {
          _id: 0,
          companyName: "$_id",
          clientName: 1,
          id: 1,
          fee: 1,
          totalHours: 1,
          jobName: 1,
          lead: 1,
          jobHolder: 1,
          source: 1,
          clientType: 1,
          partner: 1,
          createdAt: 1,
          currentDate: 1,
          activeClient: 1,
        },
      },
    ]);

    const inactiveClientsCount = await jobsModel.countDocuments({
      "job.jobStatus": "Inactive",
    });

     
    res.status(200).send({
      success: true,
      message: "All Clients!",
      clients: clients,
      uniqueClients: uniqueClients,
      inactiveClientsCount: inactiveClientsCount,
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "error while get workflow clients!",
      error: error,
    });
  }
};

// Dashboard Page (data)
export const getDashboardClients = async (req, res) => {
  try {
    const type = req.params.type;
 

    const clients = await jobsModel
      .find({ status: { $ne: type } })
      .select(" job.jobName job.jobHolder job.lead createdAt ");

    res.status(200).send({
      success: true,
      message: "All clients",
      clients: clients,
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "Error while get all job!",
      error: error,
    });
  }
};

export const dashboardCompletedClients = async (req, res) => {
  try {
    const clients = await jobsModel
      .find({ status: "completed" })
      .select(" job.jobName job.jobHolder createdAt ");

    res.status(200).send({
      success: true,
      message: "All clients",
      clients: clients,
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "Error while get all job!",
      error: error,
    });
  }
};

// Update Work Plan
export const updateWorkPlan = async (req, res) => {
  try {
    const jobId = req.params.id;
    const { workPlan } = req.body;

    if (!jobId) {
      return res.status(400).send({
        success: false,
        message: "Job id is required!",
      });
    }
    const clientJob = await jobsModel.findByIdAndUpdate(
      { _id: jobId },
      { workPlan: workPlan },
      { new: true }
    );

    // Push activity to activities array
    clientJob.activities.push({
      user: req.user.user._id,
      activity: `${req.user.user.name} has update work plan in this job.`,
    });

    await clientJob.save();

    // await redisClient.del('all_jobs');
    res.status(200).send({
      success: true,
      message: "Work Plan update successfully!",
      clientJob: clientJob,
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "Error in update total time!",
      error: error,
    });
  }
};

// Update (Prepared/Review/Filed)
export const updateUsers = async (req, res) => {
  try {
    const jobId = req.params.id;
    const { prepared, review, filed } = req.body;


    console.log("Prepared:", prepared, "Review:", review, "Filed:", filed);

    const job = await jobsModel.findById(jobId);

    if (!job) {
      return res.status(404).send({
        success: false,
        message: "Job not found!",
      });
    }

    const clientJob = await jobsModel.findByIdAndUpdate(
      { _id: job._id },
      {
        $set: {
          prepared: prepared || job.prepared,
          review: review || job.review,
          filed: filed || job.filed,
        },
      },
      { new: true }
    );


        if (req.user?.user?.name !== clientJob?.job?.jobHolder) {
      const notiUser = await userModel
        .findOne({ name: clientJob?.job?.jobHolder })
        .select("_id");
      if (notiUser) {
        emitJobUpdate(true, { userId: notiUser._id, updated_job: null });
      }
    }
    // await redisClient.del('all_jobs');
    res.status(200).send({
      success: true,
      message: "Job holder updated successfully!",
      clientJob: clientJob,
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "Error in update job holder !",
      error: error,
    });
  }
};

// Create Quality Control
export const createQuality = async (req, res) => {
  try {
    const jobId = req.params.id;
    const { quality } = req.body;
    if (!jobId) {
      return res.status(400).send({
        success: false,
        message: "Job Id is required!",
      });
    }
    if (!quality) {
      return res.status(400).send({
        success: false,
        message: "Quality subtask is required!",
      });
    }

    const job = await jobsModel.findById(jobId);

    if (!job) {
      return res.status(400).send({
        success: false,
        message: "Job not found!",
      });
    }

    // Count existing subtasks
    const qualityCheckCount = job.quality_Check ? job.quality_Check.length : 0;

    job.quality_Check.push({ subTask: quality, order: qualityCheckCount + 1 });

    await job.save();

    // job.quality_Check.push({ subTask: quality });

    // Push activity to activities array
    job.activities.push({
      user: req.user.user._id,
      activity: `${req.user.user.name} added quality check "${quality}" in job.`,
    });

    await job.save();


    // await redisClient.del('all_jobs');
    res.status(200).send({
      success: true,
      message: "Quality check added successfully!",
      job: job,
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      messsage: "Error in create subtask!",
      error: error,
    });
  }
};

// Update Quality Control
export const updateQuality = async (req, res) => {
  try {
    const jobId = req.params.id;
    const userId = req.user.user._id;

    const { qualityId } = req.body;
    if (!jobId) {
      return res.status(400).send({
        success: false,
        message: "Job Id is required!",
      });
    }
    if (!qualityId) {
      return res.status(400).send({
        success: false,
        message: "Quality check id is required!",
      });
    }

    const job = await jobsModel
      .findById(jobId)
      .populate({ path: "quality_Check.user", select: "name" });

    if (!job) {
      return res.status(400).send({
        success: false,
        message: "Job not found!",
      });
    }

    const qualityIndex = job.quality_Check.findIndex(
      (item) => item._id.toString() === qualityId
    );
    if (qualityIndex === -1) {
      return res.status(400).send({
        success: false,
        message: "Quality check not found!",
      });
    }

    job.quality_Check[qualityIndex].status =
      job.quality_Check[qualityIndex].status === "process"
        ? "complete"
        : "process";
    job.quality_Check[qualityIndex].user = userId;

    
    // Push activity to activities array
    job.activities.push({
      user: req.user.user._id,
      activity: `${req.user.user.name} updated the quality check status from "${job.quality_Check[qualityIndex].status === "process" ? "complete" : "process"}" to "${job.quality_Check[qualityIndex].status}".`,
    });
    
    await job.save();

    // await redisClient.del('all_jobs');
    res.status(200).send({
      success: true,
      message: "Quality check status updated!",
      job: job,
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      messsage: "Error in update subtask!",
      error: error,
    });
  }
};

// Delete Quality Control
export const deleteQuality = async (req, res) => {
  try {
    const { jobId, qualityId } = req.params;

    if (!jobId) {
      return res.status(400).send({
        success: false,
        message: "Job Id is required!",
      });
    }
    if (!qualityId) {
      return res.status(400).send({
        success: false,
        message: "Quality check id is required!",
      });
    }

    const job = await jobsModel.findById(jobId);

    if (!job) {
      return res.status(400).send({
        success: false,
        message: "Job not found!",
      });
    }

    const qualityIndex = job.quality_Check.findIndex(
      (quality) => quality._id.toString() === qualityId
    );

    // If the subtask is not found
    if (qualityIndex === -1) {
      return res.status(400).send({
        success: false,
        message: "Quality check not found!",
      });
    }

    const toBeDeletedQuality = job.quality_Check[qualityIndex].subTask;

    job.quality_Check.splice(qualityIndex, 1);

    // Push activity to activities array
    job.activities.push({
      user: req.user.user._id,
      activity: `${req.user.user.name} has deleted quality check in this job. Deleted quality check: ${toBeDeletedQuality}`,
    });

    await job.save();


    // await redisClient.del('all_jobs');
    res.status(200).send({
      success: true,
      message: "Quality check deleted!",
      job: job,
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      messsage: "Error in delete subtask!",
      error: error,
    });
  }
};

// Reordering Subtasks
export const reordering = async (req, res) => {
  try {
    const jobId = req.params.id;
    const { qualities } = req.body;

    // Validate input
    if (!jobId) {
      return res.status(400).json({
        success: false,
        message: "Job Id is required!",
      });
    }
    if (!qualities || !Array.isArray(qualities)) {
      return res.status(400).json({
        success: false,
        message: "Invalid quality check format. Must be an array of tasks!",
      });
    }

    // Fetch the task to ensure it exists
    const job = await jobsModel.findById(jobId);

    if (!job) {
      return res.status(404).json({
        success: false,
        message: "Job not found!",
      });
    }

    // Update the order of each subtask
    await Promise.all(
      qualities.map((stask, index) =>
        jobsModel.updateOne(
          { "quality_Check._id": stask._id },
          { $set: { "quality_Check.$.order": index + 1 } }
        )
      )
    );

    // await redisClient.del('all_jobs');
    res.status(200).json({
      success: true,
      message: "Quality check order updated successfully!",
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: "Error while reordering quality check!",
      error: error.message,
    });
  }
};

// Add Quility Check to All Jobs
export const createQualityForAllJobs = async (req, res) => {
  try {
    const { quality } = req.body;

    if (!quality) {
      return res.status(400).send({
        success: false,
        message: "Quality subtask is required!",
      });
    }

    // Find all jobs with status "Progress"
    const jobs = await jobsModel.find({ jobStatus: "Progress" });

    if (!jobs || jobs.length === 0) {
      return res.status(404).send({
        success: false,
        message: "No jobs found with status 'Progress'!",
      });
    }

    // Iterate through all jobs and add the quality check
    const updatePromises = jobsModel.map(async (job) => {
      const qualityCheckCount = job.quality_Check
        ? job.quality_Check.length
        : 0;

      // Add new quality check subtask
      job.quality_Check.push({
        subTask: quality,
        order: qualityCheckCount + 1,
      });

      // Save the updated job
      return job.save();
    });

    // Wait for all updates to complete
    await Promise.all(updatePromises);

    // await redisClient.del('all_jobs');
    res.status(200).send({
      success: true,
      message: "Quality check added to all jobs in progress!",
    });
  } catch (error) {
    console.error(error);
    res.status(500).send({
      success: false,
      message: "Error adding quality check to jobs!",
      error: error.message,
    });
  }
};
















export const addJobActivity = async (req, res) => {

  const jobId = req.params.jobId;
  const activityText = req.body.activityText || "moved this job to Leads!"

  try {

      const clientJob = await jobsModel.findOne( { _id: jobId }, );
       
      // Push activity to activities array
      clientJob.activities.push({
        user: req.user.user._id,
        activity: `${req.user.user.name} ${activityText}`,
      });

      await clientJob.save();

        res.status(200).send({
          success: true,
          message: "Job Actitivites Added successfully!",
          clientJob: clientJob,
        });




  } catch (error) {
    

res.status(500).send({
  success: false,
  message: "Error adding quality check to jobs!",
  error: error.message,
});
  }




}


















export const getClientId = async (req, res) => {
  try {
    const { companyName } = req.query;

    if (!companyName) {
      return res.status(400).send({
        success: false,
        message: "Client ID is required.",
      });
    } 

 

    const client = await jobsModel.findOne({
      companyName: companyName
    }).sort({ _id: 1 });

    if (!client) {
      return res.status(404).send({
        success: false,
        message: "Client not found.",
      });
    }

    res.status(200).send({
      success: true,
      message: "Client found successfully!",
      client: client,
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "Error while fetching client ID!",
      error: error,
    });
  }
}














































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

    case "Expired":
      return {
        $lt: startOfToday,
      };

    case "Today":
      return {
        $gte: startOfToday,
        $lt: endOfToday,
      };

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

    case "30 Days": {
      const future = new Date(startOfToday);
      future.setDate(future.getDate() + 30);

      return {
        $gte: startOfToday,
        $lte: future,
      };
    }

    case "60 Days": {
      const future = new Date(startOfToday);
      future.setDate(future.getDate() + 60);

      return {
        $gte: startOfToday,
        $lte: future,
      };
    }

    case "Upcoming":
      return {
        $gte: startOfToday,
      };

    default:
      return null;
  }
};































const applyEmailMasking = (clients = []) => {
  return clients.map((client) => {
    // 1. Shallow copy the original client
    const maskedClient = { ...client };

    // 2. Only modify the key if it actually exists on the copy
    if ('email' in maskedClient) {
      maskedClient.email = maskEmail(maskedClient.email);
    }
  

    return maskedClient;
  });
};





const applyPhoneMasking = (clients = []) => {
  return clients.map((client) => {
    // 1. Shallow copy the original client
    const maskedClient = { ...client };
 
    
    if ('phone' in maskedClient) {
      maskedClient.phone = maskPhone(maskedClient.phone);
    }

    return maskedClient;
  });
};




 

export const getAllClientJobs = async (req, res) => {
  try {
    // Pagination
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 50;
    const skip = (page - 1) * limit;

    // Sorting
    const sortField = req.query.sortField || "currentDate";
    const sortOrder = req.query.sortOrder === "asc" ? 1 : -1;

    // Build query dynamically
    const query = buildJobsQuery(req.query);

    let select_string = PROGRESS_SELECT_STRING;

    if(req.query.status === "completed") {
      select_string = COMPLETED_SELECT_STRING;
    }

    const [clients, summaryResult] = await Promise.all([
      jobsModel
        .find(query)
        .select(
          select_string
        )
        .populate("data")
        .sort({ _id: 1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      // Totals over ALL matching docs — no skip/limit here
      jobsModel.aggregate([
        { $match: query },
        {
          $facet: {
            totalCount: [{ $count: "count" }],

            overall: [
              {
                $group: {
                  _id: null,
                  totalHours: {
                    $sum: { $convert: { input: "$totalHours", to: "double", onError: 0, onNull: 0 } },
                  },
                  totalFee: {
                    $sum: { $convert: { input: "$fee", to: "double", onError: 0, onNull: 0 } },
                  },
                },
              },
            ],

            // One row per client, so a client with several job entries
            // isn't double-counted in the "paid fee" total
            uniqueClients: [
              { $sort: { currentDate: -1 } },
              {
                $group: {
                  _id: "$companyName",
                  clientPaidFee: { $first: "$clientPaidFee" },
                },
              },
              {
                $group: {
                  _id: null,
                  totalClientPaidFee: {
                    $sum: { $convert: { input: "$clientPaidFee", to: "double", onError: 0, onNull: 0 } },
                  },
                },
              },
            ],
          },
        },
      ]),
    ]);

    let clientsResult = clients;

    if (!isAdmin(req) && !hasPermission(req, "Jobs", "Email")) {
      clientsResult = applyEmailMasking(clientsResult);
    }

    if (!isAdmin(req) && !hasPermission(req, "Jobs", "Phone")) {
      clientsResult = applyPhoneMasking(clientsResult);
    }

    const total = summaryResult[0]?.totalCount[0]?.count || 0;
    const overall = summaryResult[0]?.overall[0] || {};
    const uniqueClients = summaryResult[0]?.uniqueClients[0] || {};

    res.status(200).send({
      success: true,
      message: "All clients",
      clients: clientsResult,
      summary: {
        totalHours: Math.round(overall.totalHours || 0),
        totalFee: Math.round(overall.totalFee || 0),
        totalClientPaidFee: Math.round(uniqueClients.totalClientPaidFee || 0),
      },
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "Error while get all job!",
      error,
    });
  }
};












// Only the fields flattenData() needs. Add more here if you add CSV columns.
const EXPORT_SELECT_STRING =
  "clientName companyName job totalHours currentDate label partner data";

export const exportClientJobs = async (req, res) => {
  try {
    // Same filters as the table (status, search, column filters), but no pagination
    const query = buildJobsQuery(req.query);

    const jobs = await jobsModel
      .find(query)
      .select(EXPORT_SELECT_STRING)
      .populate("data", "name")
      .sort({ _id: 1 }) // same order as the table
      .limit(MAX_EXPORT_ROWS + 1) // +1 so we can detect truncation
      .lean();

    const truncated = jobs.length > MAX_EXPORT_ROWS;
    const clients = truncated ? jobs.slice(0, MAX_EXPORT_ROWS) : jobs;

    res.status(200).send({
      success: true,
      message: "Jobs exported",
      clients,
      total: clients.length,
      truncated,
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "Error while exporting jobs!",
    });
  }
};




export const getAllClientJobsW = async (req, res) => {

  try {

    // Pagination
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 50;

    const skip = (page - 1) * limit;

    // Sorting
    const sortField = req.query.sortField || "currentDate";
    const sortOrder = req.query.sortOrder === "asc" ? 1 : -1;

    // Build query dynamically
    const query = buildJobsQuery(req.query);

    // Fetch clients
    let clients = await jobsModel
      .find(query)
      .select(
        "clientName companyName regNumber email phone fee currentDate totalHours totalTime jobRef job.jobName job.yearEnd job.jobDeadline job.workDeadline job.jobStatus job.lead job.leadUser job.jobHolder comments._id comments.status label source data activeClient clientType partner clientPaidFee"
      )
      .populate("data")
      // .sort({ [sortField]: sortOrder })
      .sort({ _id: 1 })
      .skip(skip)
      .limit(limit)
      .lean();

    
    if(!isAdmin(req) && !hasPermission(req, "Jobs", "Email") ) {
      clients = applyEmailMasking(clients)
    }

    if(!isAdmin(req) && !hasPermission(req, "Jobs", "Phone") ) {
      clients = applyPhoneMasking(clients)
    }

    // Count total
    const total = await jobsModel.countDocuments(query);

    res.status(200).send({
      success: true,
      message: "All clients",

      clients: clients,

      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    });

  } catch (error) {

    console.log(error);

    res.status(500).send({
      success: false,
      message: "Error while get all job!",
      error,
    });
  }
};















export const getJobsStats = async (req, res) => {
  try {
    const { jobName, jobHolder, ...restQuery } = req.query;

    // 1. Build Matches
    // Removed the unused `baseMatchWithoutJobName` to save CPU cycles
    const baseMatch = buildJobsQuery(req.query);
    const baseMatchWithoutJobHolder = buildJobsQuery({ ...restQuery, jobName });
    const restQueryMatch = buildJobsQuery(restQuery);

    // 2. Standardize Date
    // Creates a clean date object set exactly to local midnight
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // 3. Extract Complex Logic
    // Moving the massive $switch statement outside the pipeline array makes 
    // the aggregation immensely easier to read and maintain.
    const dueStatusSwitchLogic = {
      $switch: {
        branches: [
          // OVERDUE: deadline < today
          {
            case: { $lt: ["$job.jobDeadline", today] },
            then: "overdue"
          },
          // DUE: (yearEnd <= today AND deadline > today) OR (deadline === today)
          {
            case: {
              $or: [
                {
                  $and: [
                    { $lte: ["$job.yearEnd", today] },
                    { $gt: ["$job.jobDeadline", today] }
                  ]
                },
                {
                  $eq: [
                    { $dateTrunc: { date: "$job.jobDeadline", unit: "day" } },
                    today
                  ]
                }
              ]
            },
            then: "due"
          },
          // UPCOMING: deadline > today AND yearEnd > today
          {
            case: {
              $and: [
                { $gt: ["$job.jobDeadline", today] },
                { $gt: ["$job.yearEnd", today] }
              ]
            },
            then: "upcoming"
          }
        ],
        default: "other"
      }
    };

    // 4. Execute Aggregation
    const stats = await jobsModel.aggregate([
      {
        $facet: {
          allJobsCount: [
            { $match: restQueryMatch },
            { $count: "count" }
          ],
          userJobCounts: [
            { $match: baseMatchWithoutJobHolder },
            { $group: { _id: "$job.jobHolder", count: { $sum: 1 } } }
          ],
          departmentJobCounts: [
            { $match: restQueryMatch },
            { $group: { _id: "$job.jobName", count: { $sum: 1 } } }
          ],
          jobStatusJobCounts: [
            { $match: baseMatch },
            { $group: { _id: "$job.jobStatus", count: { $sum: 1 } } }
          ],
          dueStatusCounts: [
            { $match: baseMatch },
            { $group: { _id: dueStatusSwitchLogic, count: { $sum: 1 } } }
          ]
        }
      }
    ]);

    // 5. Send Response
    // Using .json() is best practice over .send() for APIs.
    // stats[0] is guaranteed to exist with $facet, but fallback to {} is safer.
    return res.status(200).json({
      success: true,
      data: stats[0] || {}
    });

  } catch (error) {
    // Enterprise Error Handling: Use console.error (or a logger like Pino/Winston)
    console.error(`[JobsController] getJobsStats Error:`, error);

    return res.status(500).json({
      success: false,
      message: "An error occurred while fetching job statistics.",
      
    });
  }
};







// export const getJobsStats = async (req, res) => {
//   try {

//     // Clone query params and REMOVE dueStatus
//     const query = req.query;
    
//     const { jobName, jobHolder,  ...restQuery } = query;
    
    
//     // Build base match WITHOUT dueStatus
//     const baseMatch = buildJobsQuery(query);

//     const baseMatchWithoutJobHolder = buildJobsQuery({...restQuery, jobName});
//     const baseMatchWithoutJobName = buildJobsQuery({...restQuery, jobHolder});

//     const restQueryMatch = buildJobsQuery({...restQuery});

//     const today = new Date();
//     today.setHours(0, 0, 0, 0);
    
//     const stats = await jobsModel.aggregate([
      
//       // { $match: match },
      
//       {
//         $facet: {
          
//           // =========================
//           // TOTAL JOB COUNT
//           // =========================
//           allJobsCount: [
//              { $match: restQueryMatch },
//              { $count: "count" }
//           ],

//           // =========================
//           // USER WISE JOB COUNT
//           // =========================
//           userJobCounts: [
//              { $match: baseMatchWithoutJobHolder },
//              {
//               $group: {
//                 _id: "$job.jobHolder",
//                 count: { $sum: 1 }
//               }
//             }
//           ],
          
//           // =========================
//           // DEPARTMENT COUNT
//           // =========================
//           departmentJobCounts: [
//              { $match: restQueryMatch },
//              {
//                $group: {
//                 _id: "$job.jobName",
//                 count: { $sum: 1 }
//               }
//             }
//           ],

//           // =========================
//           // STATUS COUNT
//           // =========================
//           jobStatusJobCounts: [
//             { $match: baseMatch },
//             {
//               $group: {
//                 _id: "$job.jobStatus",
//                 count: { $sum: 1 }
//               }
//             }
//           ],
          
//           // =========================
//           // DUE STATUS COUNTS
//           // =========================
//           dueStatusCounts: [
//             { $match: baseMatch },
            
//             {
//               $group: {
                
//                 _id: {
//                   $switch: {
                    
//                     branches: [
                      
//                       // =====================
//                       // OVERDUE
//                       // deadline < today
//                       // =====================
//                       {
//                         case: {
//                           $lt: [
//                             "$job.jobDeadline",
//                             today
//                           ]
//                         },
//                         then: "overdue"
//                       },
                      
//                       // =====================
//                       // DUE
//                       // (yearEnd <= today AND deadline > today)
//                       // OR (deadline === today)
//                       // =====================
//                       {
//                         case: {
//                           $or: [

//                             {
//                               $and: [
//                                 {
//                                   $lte: [
//                                     "$job.yearEnd",
//                                     today
//                                   ]
//                                 },
//                                 {
//                                   $gt: [
//                                     "$job.jobDeadline",
//                                     today
//                                   ]
//                                 }
//                               ]
//                             },

//                             {
//                               $eq: [

//                                 {
//                                   $dateTrunc: {
//                                     date: "$job.jobDeadline",
//                                     unit: "day"
//                                   }
//                                 },

//                                 today
//                               ]
//                             }
                            
//                           ]
//                         },
//                         then: "due"
//                       },

//                       // =====================
//                       // UPCOMING
//                       // deadline > today
//                       // AND yearEnd > today
//                       // =====================
//                       {
//                         case: {
//                           $and: [
//                             {
//                               $gt: [
//                                 "$job.jobDeadline",
//                                 today
//                               ]
//                             },
//                             {
//                               $gt: [
//                                 "$job.yearEnd",
//                                 today
//                               ]
//                             }
//                           ]
//                         },
//                         then: "upcoming"
//                       }

//                     ],
                    
//                     default: "other"
                    
//                   }
//                 },
                
//                 count: { $sum: 1 }
                
//               }
//             }

//           ]
          
//         }
//       }
      
//     ]);
    
//     res.status(200).send({
//       success: true,
//       data: stats[0]
//     });

//   } catch (error) {
    
//     console.log(error);
    
//     res.status(500).send({
//       success: false,
//       message: "Error fetching stats",
//       error
//     });

//   }
// };


























export const getUniqueClientJobs = async (req, res) => {
  try {
    // Pagination
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 50;
    const skip = (page - 1) * limit;

    // Build query
    const query = buildJobsQuery(req.query);

    const pipeline = [
      // Step 1: Apply filters
      { $match: query },

      // Step 2: Sort BEFORE grouping — decides WHICH job is kept
      { $sort: { _id: 1 } },

      // Step 3: Group by company, keep FIRST document
      {
        $group: {
          _id: "$companyName",
          doc: { $first: "$$ROOT" },
        },
      },

      // Step 4: Restore original document shape
      { $replaceRoot: { newRoot: "$doc" } },

      // Step 5: fan out into page / count / totals in one pass
      {
        $facet: {
          paginated: [{ $skip: skip }, { $limit: limit }],

          totalCount: [{ $count: "total" }],

          summary: [
            {
              $group: {
                _id: null,
                totalHours: {
                  $sum: { $convert: { input: "$totalHours", to: "double", onError: 0, onNull: 0 } },
                },
                totalFee: {
                  $sum: { $convert: { input: "$fee", to: "double", onError: 0, onNull: 0 } },
                },
                totalClientPaidFee: {
                  $sum: { $convert: { input: "$clientPaidFee", to: "double", onError: 0, onNull: 0 } },
                },
              },
            },
          ],
        },
      },
    ];

    const [result] = await jobsModel.aggregate(pipeline);

    let clients = result?.paginated || [];

    // Populate (after aggregation)
    await jobsModel.populate(clients, { path: "data" });

    if (!isAdmin(req) && !hasPermission(req, "Jobs", "Email")) {
      clients = applyEmailMasking(clients);
    }

    if (!isAdmin(req) && !hasPermission(req, "Jobs", "Phone")) {
      clients = applyPhoneMasking(clients);
    }

    const total = result?.totalCount[0]?.total || 0;
    const summary = result?.summary[0] || {};

    res.status(200).send({
      success: true,
      message: "Unique clients",
      clients,
      summary: {
        totalHours: Math.round(summary.totalHours || 0),
        totalFee: Math.round(summary.totalFee || 0),
        totalClientPaidFee: Math.round(summary.totalClientPaidFee || 0),
      },
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.log(error);

    res.status(500).send({
      success: false,
      message: "Error while get all job!",
      error,
    });
  }
};





 

export const exportUniqueClientJobs = async (req, res) => {
  try {
    // Same filters as the table
    const query = buildJobsQuery(req.query);

    const pipeline = [
      // 1. Apply filters
      { $match: query },

      // 2. Keep only the fields the CSV needs BEFORE grouping,
      //    so $$ROOT doesn't carry full documents through the group stage
      {
        $project: {
          clientName: 1,
          companyName: 1,
          job: 1,
          totalHours: 1,
          currentDate: 1,
          label: 1,
          partner: 1,
          data: 1,
        },
      },

      // 3. Same sort as the list, so the SAME job is kept per company
      { $sort: { _id: 1 } },

      // 4. One row per company, keep the first
      {
        $group: {
          _id: "$companyName",
          doc: { $first: "$$ROOT" },
        },
      },

      // 5. Restore document shape
      { $replaceRoot: { newRoot: "$doc" } },

      // 6. $group doesn't guarantee output order, so sort again for a stable CSV
      { $sort: { _id: 1 } },

      // 7. Cap (+1 to detect truncation)
      { $limit: MAX_EXPORT_ROWS + 1 },
    ];

    const jobs = await jobsModel
      .aggregate(pipeline)
      .allowDiskUse(true); // grouping a large collection can exceed the 100MB stage limit

    const truncated = jobs.length > MAX_EXPORT_ROWS;
    const clients = truncated ? jobs.slice(0, MAX_EXPORT_ROWS) : jobs;

    // Populate after aggregation, same as your list controller
    await jobsModel.populate(clients, { path: "data", select: "name" });

    res.status(200).send({
      success: true,
      message: "Unique clients exported",
      clients,
      total: clients.length,
      truncated,
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({
      success: false,
      message: "Error while exporting unique clients!",
    });
  }
};







export const getUniqueClientJobs2 = async (req, res) => {

  try {

    // Pagination
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 50;
    const skip = (page - 1) * limit;

    // Sorting
    // const sortField = req.query.sortField || "currentDate";
    // const sortOrder = req.query.sortOrder === "asc" ? 1 : -1;

    // Build query
    const query = buildJobsQuery(req.query);

    const pipeline = [

      // Step 1: Apply filters
      { $match: query },
      
      // Step 2: Sort BEFORE grouping
      // This decides WHICH job is kept
      {
        $sort: {
          _id : 1
        }
      },
      
      // Step 3: Group by company
      {
        $group: {
          _id: "$companyName",
          
          // keep FIRST document
          doc: {
            $first: "$$ROOT"
          }
          
        }
      },
      
      // Step 4: Restore original document
      {
        $replaceRoot: {
          newRoot: "$doc"
        }
      },
      
      // Step 5: Pagination
      {
        $skip: skip
      },

      {
        $limit: limit
      }

    ];

    let clients =
      await jobsModel.aggregate(pipeline);

    // Populate (after aggregation)
    await jobsModel.populate(
      clients,
      { path: "data" }
    );

    // Count total UNIQUE companies
    const totalResult =
      await jobsModel.aggregate([

        { $match: query },
        
        {
          $group: {
            _id: "$companyName"
          }
        },
        

        {
          $count: "total"
        }

      ]);

    const total =
      totalResult.length
        ? totalResult[0].total
        : 0;



        
    if(!isAdmin(req) && !hasPermission(req, "Jobs", "Email") ) {
      clients = applyEmailMasking(clients)
    }

    if(!isAdmin(req) && !hasPermission(req, "Jobs", "Phone") ) {
      clients = applyPhoneMasking(clients)
    }

    res.status(200).send({
      success: true,
      message: "Unique clients",

      clients,

      pagination: {
        total,
        page,
        limit,
        totalPages:
          Math.ceil(total / limit),
      },

    });

  } catch (error) {

    console.log(error);

    res.status(500).send({
      success: false,
      message: "Error while get all job!",
      error,
    });

  }
};


























export const getUniqueClientJobsStats = async (req, res) => {

  try {

    const query = req.query;

    const { jobName, ...restQuery } = query;

    // Build filters
    const baseMatch = buildJobsQuery(query);
    const baseMatchWithoutJobName = buildJobsQuery({ ...restQuery });

    const today = new Date();
    today.setHours(0, 0, 0, 0);
 
    const stats = await jobsModel.aggregate([

      {
        $facet: {

          // =========================
          // UNIQUE CLIENT JOBS COUNT
           
          // =========================
          allJobsCount: [
            
            { $match: baseMatchWithoutJobName }, 
            
            { $sort: { _id: 1 } },
            
            {
              $group: {
                _id: "$companyName",
                // doc: { $first: "$$ROOT" }
              }
            },
            

            {
              $count: "count"
            }

          ],

          // =========================
          // USER WISE JOB COUNT
          // =========================
        userJobCounts: [

            // 1. FILTER
            
            { $match: baseMatch},
            
            // { $sort: { _id: 1 } },
            
            
            // {
            //   $group: {
            //     _id: "$companyName",
            //     doc: { $first: "$$ROOT" }
            //   }
            // },
            
            
            // {
            //   $replaceRoot: {
            //     newRoot: "$doc"
            //   }
            // },
            
            
            {
              $group: {
                _id: "$job.jobHolder",
                // jobs: { $push: "$$ROOT" },
                count: { $sum: 1 }
              }
            }
            
          ],

          // =========================
          // DEPARTMENT COUNT
          // =========================
          departmentJobCounts: [
            
            { $match: baseMatchWithoutJobName },
            
            // { $sort: { _id: 1 } },
            
            // {
            //   $group: {
            //     _id: "$companyName",
            //     doc: { $first: "$$ROOT" }
            //   }
            // },
            
            // {
            //   $replaceRoot: {
            //     newRoot: "$doc"
            //   }
            // },


            
            {
              $group: {
                _id: "$job.jobName",
                count: { $sum: 1 }
              }
            }

          ],

          // =========================
          // STATUS COUNT
          // =========================
          jobStatusJobCounts: [
            
            { $match: baseMatch },
            
            // { $sort: { _id: 1 } },
            
            // {
            //   $group: {
            //     _id: "$companyName",
            //     doc: { $first: "$$ROOT" }
            //   }
            // },
            
            // {
            //   $replaceRoot: {
            //     newRoot: "$doc"
            //   }
            // },
            
            {
              $group: {
                _id: "$job.jobStatus",
                count: { $sum: 1 }
              }
            }

          ],

          // =========================
          // DUE STATUS COUNTS
          // =========================
          dueStatusCounts: [

            { $match: baseMatch },
            
            // { $sort: { _id: 1 } },
            
            // {
            //   $group: {
            //     _id: "$companyName",
            //     doc: { $first: "$$ROOT" }
            //   }
            // },
            
            // {
            //   $replaceRoot: {
            //     newRoot: "$doc"
            //   }
            // },
            
            {
              $group: {

                _id: {
                  $switch: {

                    branches: [

                      {
                        case: {
                          $lt: [
                            "$job.jobDeadline",
                            today
                          ]
                        },
                        then: "overdue"
                      },

                      {
                        case: {
                          $or: [

                            {
                              $and: [
                                {
                                  $lte: [
                                    "$job.yearEnd",
                                    today
                                  ]
                                },
                                {
                                  $gt: [
                                    "$job.jobDeadline",
                                    today
                                  ]
                                }
                              ]
                            },

                            {
                              $eq: [

                                {
                                  $dateTrunc: {
                                    date: "$job.jobDeadline",
                                    unit: "day"
                                  }
                                },

                                today
                              ]
                            }

                          ]
                        },
                        then: "due"
                      },

                      {
                        case: {
                          $and: [
                            {
                              $gt: [
                                "$job.jobDeadline",
                                today
                              ]
                            },
                            {
                              $gt: [
                                "$job.yearEnd",
                                today
                              ]
                            }
                          ]
                        },
                        then: "upcoming"
                      }

                    ],

                    default: "other"

                  }
                },

                count: { $sum: 1 }

              }
            }

          ]

        }

      }

    ]);
 

     
    res.status(200).send({
      success: true,
      data: stats[0]
    });

  } catch (error) {

    console.log(error);

    res.status(500).send({
      success: false,
      message: "Error fetching stats",
      error
    });

  }

};













 




















































































































































































export const getJobsChartData = async (req, res) => {
  try {
    const {
      startDate, endDate, view = "monthly", tz = "+05:00",
      metric = "prepared", dateBasis = "workDeadline",
    } = req.query;

    if (!Object.hasOwn(JOB_METRICS, metric)) {
      return res.status(400).json({ error: `metric must be one of ${Object.keys(JOB_METRICS).join(", ")}` });
    }
    if (!Object.hasOwn(JOB_DATE_BASES, dateBasis)) {
      return res.status(400).json({ error: `dateBasis must be one of ${Object.keys(JOB_DATE_BASES).join(", ")}` });
    }
    if (!VALID_VIEWS.includes(view)) {
      return res.status(400).json({ error: `view must be one of ${VALID_VIEWS.join(", ")}` });
    }
    if (!/^[+-]\d{2}:\d{2}$/.test(tz)) {
      return res.status(400).json({ error: "tz must look like +05:00" });
    }
    if (view === "daily") {
      if (!startDate || !endDate) {
        return res.status(400).json({ error: "startDate and endDate are required for daily view" });
      }
      const days = moment(endDate).diff(moment(startDate), "days") + 1;
      if (days > MAX_DAILY_RANGE_DAYS) {
        return res.status(400).json({ error: `Daily view supports at most ${MAX_DAILY_RANGE_DAYS} days` });
      }
    }

    const meta = JOB_METRICS[metric];
    const { nameField, goalName } = meta;
    const dateField = JOB_DATE_BASES[dateBasis](meta);
    const dateRef = `$${dateField}`;

    const resolvedUsers = await resolveUsers(parseRequestedUsers(req.query));
    const { labels, periodKeys, dayMeta } = buildLabels(view, startDate, endDate, tz);

    const withTz = (op) => ({ [op]: { date: dateRef, timezone: tz } });
    

    const groupId =
      view === "daily"
        ? { day: { $dateToString: { format: "%Y-%m-%d", date: dateRef, timezone: tz } } }
        : view === "weekly"
          ? { year: withTz("$isoWeekYear"), week: withTz("$isoWeek") }
          : { year: withTz("$year"), month: withTz("$month") };

    const periodKeyOf = (id) =>
      view === "daily" ? id.day
      : view === "weekly" ? `${id.year}-W${id.week}`
      : `${id.year}-${id.month}`;

    const dateRange = buildJobDateRange(view, startDate, endDate, tz);

    const series = await Promise.all(
      resolvedUsers.map(async (ru) => {
        const countType = `${goalName}${ru.goalTypeSuffix}`;

        const [jobsAgg, targetCounts] = await Promise.all([
          jobsModel.aggregate([
            ...jobsPipeline(ru, nameField, dateField, dateRange),
            { $group: { _id: groupId, count: { $sum: 1 } } },
          ]),
          getJobGoalTargets({ ru, countType, view, startDate, endDate, tz, labels, periodKeys, dayMeta }),
        ]);

        const counts = new Array(labels.length).fill(0);
        jobsAgg.forEach((item) => {
          const idx = periodKeys[periodKeyOf(item._id)];
          if (idx !== undefined) counts[idx] = item.count;
        });

        return { user: ru.label, counts, targetCounts };
      }),
    );


    // console.log("Resolved Users:", resolvedUsers);
    // console.log("Labels:", labels);
    // console.log("Period Keys:", periodKeys);
    // console.log("Day Meta:", dayMeta);
    // console.log("Series Data:", series);
    // console.log("Date Basis:", dateBasis);

    return res.json({ view, metric, dateBasis, labels, series });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Server Error" });
  }
};






























export const getJobsChartStats = async (req, res) => {
  try {
    const { startDate, endDate, dateBasis = "workDeadline" } = req.query;

    if (!Object.hasOwn(JOB_DATE_BASES, dateBasis)) {
      return res.status(400).json({ error: `dateBasis must be one of ${Object.keys(JOB_DATE_BASES).join(", ")}` });
    }

    const resolvedUsers = await resolveUsers(parseRequestedUsers(req.query));
    const hasRange = startDate && endDate;
    const dateRange = hasRange
      ? { $gte: new Date(startDate), $lte: new Date(endDate) }
      : { $ne: null };

    const stats = await Promise.all(
      resolvedUsers.map(async (ru) => {
        const entries = await Promise.all(
          Object.entries(JOB_METRICS).map(async ([key, meta]) => {
            const dateField = JOB_DATE_BASES[dateBasis](meta);
            const countType = `${meta.goalName}${ru.goalTypeSuffix}`;

            const goalFilters = {
              goalType: { $in: [countType] },
              jobHolder: { $in: ru.goalJobHolderIds },
            };
            if (hasRange) {
              goalFilters.startDate = { $gte: new Date(startDate), $lte: new Date(endDate) };
            }

            const [jobsAgg, goalsAgg] = await Promise.all([
              jobsModel.aggregate([
                ...jobsPipeline(ru, meta.nameField, dateField, dateRange),
                { $count: "total" },
              ]),
              goalModel.aggregate([
                { $match: goalFilters },
                { $group: { _id: null, total: { $sum: { $ifNull: ["$achievement", 0] } } } },
              ]),
            ]);

            return [key, { total: jobsAgg[0]?.total || 0, target: goalsAgg[0]?.total || 0 }];
          }),
        );

        return { user: ru.label, ...Object.fromEntries(entries) };
      }),
    );

    return res.json({ dateBasis, stats });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Server Error" });
  }
};


















































































// ---------- helpers (put above the controller) ----------

// Top-level client fields to track (label shown in the activity text).
// "fee" is skipped because it mirrors job.fee and would be logged twice.
const CLIENT_FIELDS = {
  clientName: "Client name",
  regNumber: "Reg number",
  companyName: "Company name",
  email: "Email",
  phone: "Phone",
  totalHours: "Total hours",
  currentDate: "Current date",
  source: "Source",
  clientType: "Client type",
  partner: "Partner",
  country: "Country",
  ctLogin: "CT login",
  ctPassword: "CT password",
  pyeLogin: "PYE login",
  pyePassword: "PYE password",
  trLogin: "TR login",
  trPassword: "TR password",
  vatLogin: "VAT login",
  vatPassword: "VAT password",
  authCode: "Auth code",
  utr: "UTR",
  personalCode: "Personal code",
  isActive: "Active status",
  clientPaidFee: "Client paid fee",
};

// Fields inside the nested `job` object
const JOB_FIELDS = {
  jobName: "Job name",
  yearEnd: "Year end",
  jobDeadline: "Job deadline",
  workDeadline: "Work deadline",
  hours: "Hours",
  fee: "Fee",
  jobStatus: "Job status",
  notes: "Notes",
  subscription: "Subscription",
  lead: "Lead",
  leadUser: "Lead user",
  jobHolder: "Job holder",
  docLink: "Doc link",
};

// Normalise values so "", null, undefined, Date vs ISO string compare correctly
const normalize = (v) => {
  if (v === undefined || v === null) return "";
  if (v instanceof Date) return isNaN(v) ? "" : v.toISOString().slice(0, 10);
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v)) return v.slice(0, 10);
  return String(v).trim();
};

// Returns an array of readable change strings
const diffFields = (oldObj = {}, newObj = {}, fields, prefix = "") => {
  const changes = [];
  for (const [key, label] of Object.entries(fields)) {
    // Skip keys that weren't sent at all, so we don't log noise
    if (newObj[key] === undefined) continue;

    const oldVal = normalize(oldObj?.[key]);
    const newVal = normalize(newObj[key]);

    if (oldVal !== newVal) {
      changes.push(
        `${prefix}${label} changed from "${oldVal || "empty"}" to "${newVal || "empty"}"`
      );
    }
  }
  return changes;
};

// ---------- controller ----------

export const updateClientJob = async (req, res) => {
  try {
    const {
      clientName, regNumber, companyName, email, phone, totalHours,
      currentDate, source, clientType, partner, country, fee,
      ctLogin, pyeLogin, trLogin, vatLogin, authCode,
      ctPassword, pyePassword, trPassword, vatPassword,
      utr, personalCode, isActive, clientPaidFee, jobs,
    } = req.body;

    // Validation
    if (!clientName) {
      return res.status(400).send({ success: false, message: "Client name is required!" });
    }
    if (!companyName) {
      return res.status(400).send({ success: false, message: "Company name is required!" });
    }
    if (!jobs || jobs.length === 0) {
      return res.status(400).send({ success: false, message: "At least one job is required!" });
    }

    const currentUser = req.user.user;
    const userName = currentUser?.name?.trim() || "A user";

    const toActivities = (texts) =>
      texts.map((text) => ({
        user: currentUser._id,
        activity: `${userName} ${text}.`,
      }));

    for (const jobData of jobs) {
      // Values that are the same for every job in this request
      const clientValues = {
        clientName, regNumber, companyName, email, phone, totalHours,
        currentDate, source, clientType, partner, country,
        fee: jobData?.fee || "",
        ctLogin, pyeLogin, trLogin, vatLogin,
        ctPassword, pyePassword, trPassword, vatPassword,
        authCode, utr, personalCode, isActive,
        clientPaidFee: clientPaidFee || "0",
      };

      if (jobData.clientId) {
        // 1) Load the current version so we can compare
        const existing = await jobsModel.findById(jobData.clientId).lean();
        if (!existing) continue; // or return a 404 if you prefer

        // 2) Build the list of changes
        const changes = [
          ...diffFields(existing, clientValues, CLIENT_FIELDS),
          ...diffFields(existing.job, jobData, JOB_FIELDS, "updated this Job: "),
        ];

        // 3) Update + push activities in one atomic call
        const update = { $set: { ...clientValues, job: jobData } };
        if (changes.length) {
          update.$push = { activities: { $each: toActivities(changes) } };
        }

        await jobsModel.findByIdAndUpdate(jobData.clientId, update, { new: true });
      } else {
        await jobsModel.create({
          ...clientValues,
          job: jobData,
          activities: toActivities([
            `created this job${jobData?.jobName ? ` "${jobData.jobName}"` : ""}`,
          ]),
        });
      }
    }

    res.status(200).send({
      success: true,
      message: "Client job(s) updated successfully!",
    });

    // Add Activity Log (global)
    activityModel.create({
      user: currentUser._id,
      action: `${userName} update a job.`,
      entity: "Jobs",
      details: `Job Details:
              - Company Name: ${companyName || "No company provided"}
              - Job Client: ${clientName || "No client provided"}
              - Updated At: ${new Date().toISOString()}`,
    });
  } catch (error) {
    console.log(error);
    if (!res.headersSent) {
      res.status(500).send({
        success: false,
        message: "Error in updating client job(s)!",
        error: error.message,
      });
    }
  }
};