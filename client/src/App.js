import "./App.css";
import { Routes, Route, useNavigate, Navigate } from "react-router-dom";
import { useEffect, useMemo } from "react";
import { useSelector, useDispatch } from "react-redux";
import { Toaster } from "react-hot-toast";

import {
  loadAuthFromLocalStorage,
  checkTokenExpiry,
  getUserDetail,
} from "./redux/slices/authSlice";

// Components
import Layout from "./components/Loyout/Layout";
import SocketListeners from "./components/SocketListeners";
import Spinner from "./utlis/Spinner";
import TimerDueListener from "./components/TimerDueListener";
import Temp from "./components/Temp";

// Pages
import Login from "./pages/Auth/Login";
import Profile from "./pages/Auth/Profile";
import Users from "./pages/Auth/Users";
import UDashboard from "./pages/Auth/Dashboard";
import Dashboard from "./pages/dashboard/Dashboard";
import AllJobs from "./pages/Jobs/AllJobs";
import AllTasks from "./pages/Tasks/AllTasks";
import TimeSheet from "./pages/TimerSheet/TimeSheet";
import Tickets from "./pages/Tickets/Tickets";
import CompleteTickets from "./pages/Tickets/CompleteTickets";
import EmailDetail from "./pages/Tickets/EmailDetail";
// import Inbox from "./pages/Tickets/Inbox";
import Template from "./pages/Templates/Template";
import TemplateEditor from "./pages/Tickets/TemplateEditor";
import PDFEditor from "./pages/Editor/PDFEditor";
import Lead from "./pages/Lead/Lead";
import LeadsStats from "./pages/Lead/leadStats/LeadStats";
import Proposal from "./pages/Proposal/Proposal";
import Roles from "./pages/role/Roles";
import Subscription from "./pages/Subscription/Subscription";
import Goals from "./pages/Goal/Goals";
import AllLists from "./pages/lists/AllLists";
import Workflow from "./pages/Workflow/Workflow";
import Complaints from "./pages/Complaints/Complaints";
import Meeting from "./pages/Meeting/Meeting";
import HR from "./pages/HR/HR";
import NotFound from "./pages/NotFound/NotFound";

// Redux listeners
import { initTimerListener } from "./redux/slices/timerSlice";
import { initNotificationListener } from "./redux/slices/notificationSlice";
import { initReminderListener } from "./redux/slices/reminderSlice";
import ScreenshotDashboard from "./pages/AffoStaff/ScreenshotDashboard";
import AutoCreateLeadFromURL from "./pages/Lead/AutoCreateLeadFromURL";
import { getUserSettings, initSettingsListener } from "./redux/slices/settingsSlice";
import SettingsPage from "./pages/Settings/Settings";
import { initGlobalTimerListener } from "./redux/slices/globalTimerSlice";
import RegisterGlobalComponents from "./components/global/RegisterGlobalComponents";
 
import Mailbox from "./components/gmail/pages/Mailbox";
import { fetchInboxUnreadCounts } from "./redux/slices/inboxUnreadSlice";
import SignaturesModule from "./components/Signatures/SignaturesModule";
import VerifyOtp from "./pages/Auth/VerifyOtp";
import WhatsAppBox from "./components/whatsapp/pages/WhatsAppBox";
import DashboardComponent from "./components/AffotaxDashboard/DashboardComponent";
import KpiDashboard from "./components/KpiDashboard/KpiDashboard";
import TeamsPage from "./pages/Auth/Team/TeamsPage";
import EmployeeInOutChart from "./pages/TimerSheet/chart/EmployeeInOutChart";
import MailLayout from "./components/gmail/layout/MailLayout";
import MailThreadPage from "./components/gmail/pages/MailThreadPage";
import WhatsappLayout from "./components/whatsapp/layout/WhatsAppLayout";
import UserLeadChart from "./pages/Lead/userLeadChart/UserLeadChart";
import GooglesheetViewer from "./components/GoogleSheet/GoogleSheetViewer";
import ManageGooglesheets from "./components/GoogleSheet/ManageGoogleSheets ";
import { fetchMySheets } from "./redux/slices/googleSheetSlice";
import KpiTablePage from "./components/KpiTable/KpiTablePage";
import UserJobsChart from "./pages/Jobs/jobsChart/UserJobsChart";
import PendingApprovals from "./components/gmail/approvals/PendingApprovals";
import EmailAutomations from "./components/gmail/automations/EmailAutomations";
import JobWorkflowPanel from "./components/workflow/JobWorkflowPanel";
import WorkflowTemplatesPage from "./components/workflow/WorkflowTemplatesPage";
import MyWorkflowSteps from "./components/workflow/MyWorkflowSteps";
import AgentChat from "./components/AgentChat/AgentChat";
import KnowledgeBase from "./components/AgentChat/KnowledgeBase";
 
 
 

function App() {
  const navigate = useNavigate();
  const dispatch = useDispatch();


  const { auth, isLoading, isInitializing } = useSelector((state) => state.auth);
  const settings = useSelector((state) => state.settings);
  const { user, token } = auth || {};

  // Load auth from storage & check token expiry
  useEffect(() => {
    

       
    dispatch(loadAuthFromLocalStorage());
    dispatch(checkTokenExpiry());

     dispatch(fetchInboxUnreadCounts());
    dispatch(getUserSettings());

    
  }, [dispatch]);


  useEffect(() => {

   if (token) {
    dispatch(getUserDetail(user.id));
    dispatch(fetchMySheets());
  }
}, [token, dispatch]);



  // Clear caches on load (safe wrapped)
  useEffect(() => {
    if ("caches" in window) {
      caches.keys()
        .then((cacheNames) =>
          Promise.all(cacheNames.map((cacheName) => caches.delete(cacheName)))
        )
        .catch((err) => console.error("Cache clear failed:", err));
    }
  }, []);

  // Initialize socket listeners
  useEffect(() => {
    dispatch(initTimerListener());
    dispatch(initNotificationListener());
    dispatch(initSettingsListener());
    dispatch(initReminderListener());
    dispatch(initGlobalTimerListener());
  }, [dispatch]);

  // Define access-controlled routes
  const routeAccess = useMemo(
    () => ({
      Dashboard: <Route path="/dashboard" element={<Dashboard />} />,
      MyList: <Route path="/all/lists" element={<AllLists />} />,
      Users: <Route path="/users" element={<Users />} />,
      Roles: <Route path="/roles" element={<Roles />} />,
      Timesheet: <Route path="/timesheet" element={<TimeSheet />} />,
      Proposals: <Route path="/proposals" element={<Proposal />} />,
      Leads: <Route path="/leads" element={<Lead />} />,
      Tasks: <Route path="/tasks" element={<AllTasks />} />,
      Jobs: <Route path="/job-planning" element={<AllJobs />} />,
      Goals: <Route path="/goals" element={<Goals />} />,
      Workflow: <Route path="/workflow" element={<Workflow />} />,
      Complaints: <Route path="/complaints" element={<Complaints />} />,
      Meeting: <Route path="/meetings" element={<Meeting />} />,
      HR: <Route path="/hr/tasks" element={<HR />} />,
      "Affotax-Analytics": <Route path="/affotax-analytics" element={<DashboardComponent /> } />,
      "Kpi-Dashboard": <Route path="/kpi-dashboard" element={<KpiDashboard /> } />,
      Tickets: (
        <>
          <Route path="/tickets" element={<Tickets />} />
          <Route path="/tickets/complete" element={<CompleteTickets />} />
          <Route path="/ticket/detail/:id" element={<EmailDetail />} />
              {/* MAIL */}
    <Route path="/mail" element={<MailLayout />}>
      <Route index element={<Mailbox />} />
      <Route
        path=":threadId"
        element={<MailThreadPage />}
      />
    </Route>

    <Route path="/whatsapp" element={<WhatsappLayout />}>
       
      <Route
        path=":chatId?"
        element={<WhatsAppBox />}
      />
    </Route>


          {/* <Route path="/whatsapp/:chatId?" element={<WhatsAppBox />} /> */}
          {/* <Route path="/tickets/sent" element={<Sent />} /> */}
        </>
      ),
      Templates: <Route path="/templates" element={<Template />} />,
      Subscription: <Route path="/subscriptions" element={<Subscription />} />,
      Activity: <Route path="/activity" element={<ScreenshotDashboard />} />,




    }),
    []
  );

  // Filter routes based on user permissions
  const userAccessRoutes = useMemo(
    () =>
      (user?.role?.access || [])
        .map((accessItem) => routeAccess[accessItem.permission])
        .filter(Boolean),
    [user, routeAccess]
  );

  // Show spinner while initializing
  if (isInitializing || isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Spinner />
      </div>
    );
  }

  return (
    <main>
      <SocketListeners />
      <TimerDueListener />

      <Routes>
        {/* Public routes */}
        <Route path="/login" element={<Login />} />
        <Route path="/login/verify-otp" element={<VerifyOtp />} />
        <Route path="/temp/:hrTaskId" element={<Temp />} />
         

        {token ? (
          // Private routes (only for logged-in users)
          <Route element={<Layout />}>
            {userAccessRoutes}
            <Route path="/" element={<Navigate to="/employee/dashboard" replace />} />
            <Route path="/leads/stats" element={<LeadsStats />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/employee/dashboard" element={<UDashboard />} />
            <Route path="/editor/templates" element={<TemplateEditor />} />
            <Route path="/pdf/editor" element={<PDFEditor />} />
            <Route path="/leads/create" element={<AutoCreateLeadFromURL user={user}/>} />
            <Route path="/settings" element={<SettingsPage  />} />
            <Route path="/settings/signatures" element={<SignaturesModule  />} />
            <Route path="/teams" element={<TeamsPage  />} />
            <Route path="/timesheet/attendance-chart" element={<EmployeeInOutChart  />} />

            <Route path="/leads-targets" element={<UserLeadChart />} />

            <Route path="/jobs-targets" element={<UserJobsChart />} />

            <Route path="/google-sheets/manage" element={<ManageGooglesheets />} />
            <Route path="/google-sheets/:sheetId" element={<GooglesheetViewer />} />



            <Route path="/kpi-table" element={<KpiTablePage /> } />


            <Route path="/pending-approvals" element={<PendingApprovals /> } />
            {/* admin panel; the page and its API both check the role */}
            <Route path="/email-automations" element={<EmailAutomations /> } />



            <Route path="/jobs/workflow" element={<JobWorkflowPanel /> } />
            <Route path="/jobs/manage-workflow" element={<WorkflowTemplatesPage /> } />
            <Route path="/jobs/my-workflow" element={<MyWorkflowSteps /> } />




            <Route path="/ai/chat" element={<AgentChat /> } />
            <Route path="/ai/data" element={<KnowledgeBase /> } />
            
            
            
          </Route>
        ) : (
          // If no token, redirect any private route access to login
          <Route path="*" element={<Navigate to="/login" replace />} />
        )}

        {/* Catch-all fallback */}
        <Route path="*" element={<NotFound />} />
      </Routes>

      <Toaster />

      <RegisterGlobalComponents />

      
    </main>
  );
}

export default App;
