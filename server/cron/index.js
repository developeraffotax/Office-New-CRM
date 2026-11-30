import cron from "node-cron";
import {  setWatchForAffotax, setWatchForOutsource } from "../utils/setWatch.js";
import { getSentReceivedCountsPerThread } from "../controllers/ticketController.js";
import { sendDatatoGoogleSheet } from "../utils/googleSheet.js";
import { updateSendReceivedLeads } from "../utils/updateSendReceivedLeads.js";
import {cleanupStaleOnline} from "../utils/cleanupStaleOnline.js";
import { io } from "../index.js";
import { scheduleShiftEndTimer } from "./jobs/scheduleShiftEndTimer.js";
import { checkRunningTimers } from "./jobs/checkRunnningTimers.js";
import { scheduleHrDocsSync } from "./jobs/syncHrDocsJob.js";


export const setupCronJobs = () => {
  // Every 6 days at midnight
  cron.schedule("0 0 */6 * *", () => {
    console.log("🕒 Running setWatch every 6 days...");
    setWatchForAffotax();
    setWatchForOutsource();
  });

  // Daily at 11:00 PM
  cron.schedule("0 23 * * *", () => {
    console.log("🕒 Running getSentReceivedCountsPerThread at 11 PM...");
    getSentReceivedCountsPerThread();
  });


  

   // Daily at 11:15 PM
  cron.schedule("15 23 * * *", () => {
    console.log("🕒 Running getSentReceivedCountsPerThread at 11:15 PM...");
    updateSendReceivedLeads();
  });

  // Daily at 11:45 PM
  cron.schedule("45 23 * * *", () => {
    console.log("🕒 Running sendDatatoGoogleSheet at 11:45 PM...");
    sendDatatoGoogleSheet();
  });


  cron.schedule("0 0 * * *", () => cleanupStaleOnline(io)); 
 // cron.schedule("* * * * *", () => cleanupStaleOnline(io));


  // cron.schedule("*/5 * * * *", () => {
  //   console.log("🕒 Running checkRunningTimers every 5 minutes...");
  //   checkRunningTimers();
  // });


  //scheduleHrDocsSync(); // Schedule HR docs sync job (hr docs to kb chunks for ai use)


  // Run immediately once at startup
  scheduleShiftEndTimer(); // Schedule shift-end timer on startup
  //sendDatatoGoogleSheet();
  setWatchForAffotax();
  setWatchForOutsource();


  //comment it out later
  // getSentReceivedCountsPerThread();
  // updateSendReceivedLeads();
};
