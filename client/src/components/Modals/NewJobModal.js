import React, { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { style } from "../../utlis/CommonStyle";
import { BiLoaderCircle } from "react-icons/bi";
import axios from "axios";
import { CompactSelect } from "../../pages/Jobs/utils/CompactSelect";
import { trimPayload } from "../../pages/Jobs/utils/utils";
import { roleUserList, useOwnerLeadUsers } from "../../pages/Jobs/useOwnerLeadUsers";
import { LEADS_SOURCES } from "../../constants/constants";

const jobStatuses = [
  "Quote",
  "Data",
  "Progress",
  "Revision",
  "Approval",
  "Submission",
  "Billing",
  "Feedback",
  "Missing Info",
  "Inactive",
];

export default function NewJobModal({ setIsOpen, allClientJobData }) {
  const [loading, setLoading] = useState(false);
  const [clientName, setClientName] = useState("");
  const [regNumber, setRegNumber] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [email, setEmail] = useState("");

  const [phone, setPhone] = useState("");

  const [totalHours, setTotalHours] = useState("");
  const [currentDate, setCurrentDate] = useState("");
  const [source, setSource] = useState("");
  const [clientType, setClientType] = useState("Limited");
  const [partner, setPartner] = useState("Affotax");
  const [country, setCountry] = useState("");
  const [fee, setFee] = useState("");
  const [ctLogin, setCtLogin] = useState("");
  const [ctPassword, setCtPassowrd] = useState("");
  const [pyeLogin, setPyeLogin] = useState("");
  const [pyePassword, setPyePassowrd] = useState("");
  const [trLogin, setTrLogin] = useState("");
  const [trPassword, setTrPassowrd] = useState("");
  const [vatLogin, setVatLogin] = useState("");
  const [vatPassword, setVatPassowrd] = useState("");
  const [authCode, setAuthCode] = useState("");
  const [utr, setUtr] = useState("");
  const [personalCode, setPersonalCode] = useState("");

  const [clientPaidFee, setClientPaidFee] = useState("");

  const [subtaskTemplates, setSubtaskTemplates] = useState([]);

  const [submitted, setSubmitted] = useState(false);

  const [clientBookKeepingFormData, setClientBookKeepingFormData] = useState({
    jobName: "Bookkeeping",
    yearEnd: "",
    jobDeadline: "",
    workDeadline: "",
    hours: "",
    fee: "",
    lead: "",
    jobHolder: "",
    leadUser: "",

    jobStatus: "",
    subtaskTemplate: "",
  });
  const [clientPayRollFormData, setClientPayRollFormData] = useState({
    jobName: "Payroll",
    yearEnd: "",
    jobDeadline: "",
    workDeadline: "",
    hours: "",
    fee: "",
    lead: "",
    jobHolder: "",
    leadUser: "",

    jobStatus: "",
    subtaskTemplate: "",
  });
  const [clientVatReturnFormData, setClientVatReturnFormData] = useState({
    jobName: "Vat Return",
    yearEnd: "",
    jobDeadline: "",
    workDeadline: "",
    hours: "",
    fee: "",
    lead: "",
    jobHolder: "",
    leadUser: "",

    jobStatus: "",
    subtaskTemplate: "",
  });
  const [clientPersonalTaxFormData, setClientPersonalTaxFormData] = useState({
    jobName: "Personal Tax",
    yearEnd: "",
    jobDeadline: "",
    workDeadline: "",
    hours: "",
    fee: "",
    lead: "",
    jobHolder: "",
    leadUser: "",

    jobStatus: "",
    subtaskTemplate: "",
  });
  const [clientAccountsFormData, setClientAccountsFormData] = useState({
    jobName: "Accounts",
    yearEnd: "",
    jobDeadline: "",
    workDeadline: "",
    hours: "",
    fee: "",
    lead: "",
    jobHolder: "",
    leadUser: "",

    jobStatus: "",
    subtaskTemplate: "",
  });

  const [clientCompanySecFormData, setClientCompanySecFormData] = useState({
    jobName: "Company Sec",
    yearEnd: "",
    jobDeadline: "",
    workDeadline: "",
    hours: "",
    fee: "",
    lead: "",
    jobHolder: "",
    leadUser: "",

    jobStatus: "",
    subtaskTemplate: "",
  });

  const [clientAddressFormData, setClientAddressFormData] = useState({
    jobName: "Address",
    yearEnd: "",
    jobDeadline: "",
    workDeadline: "",
    hours: "",
    fee: "",
    lead: "", // CLient . owner
    jobHolder: "", // job. assign
    leadUser: "", // job. owner

    jobStatus: "",
    subtaskTemplate: "",
  });

  const [jobs, setJobs] = useState([]);
  const [users, setUsers] = useState([]);

  // The Owner and Lead dropdowns offer the users an admin defined for each
  // (every job user while a list is not set).
  const { ownerUsers, leadUsers } = useOwnerLeadUsers();
  const ownerList = roleUserList(ownerUsers, users);
  const leadList = roleUserList(leadUsers, users);

  //const sources = ["FIV", "UPW", "PPH", "Website", "Direct", "Partner"];

  const sources = useMemo(() => {
    return [...LEADS_SOURCES];
  }, []);
  const clients = ["Limited", "LLP", "Individual", "Non UK"];
  const partners = ["Affotax", "Outsource", "OTL"];

  const isJobSelected = (jobs, jobName) => {
    return jobs.some((job) => job.jobName === jobName);
  };

  const getAllTemplates = async () => {
    try {
      const { data } = await axios.get(
        `${process.env.REACT_APP_API_URL}/api/v1/subtask-lists`,
      );

      if (data && data.success) {
        const templates = data.data;
        if (templates?.length !== 0) {
          setSubtaskTemplates((prev) => {
            return templates.map((template) => template.name);
          });
        }
      }
    } catch (error) {
      console.log(error);
    }
  };

  // Get All Users

  const getAllUsers = async () => {
    try {
      const { data } = await axios.get(
        `${process.env.REACT_APP_API_URL}/api/v1/user/get_all/users`,
      );
      setUsers(
        data?.users?.filter((user) =>
          user?.role?.access?.some((item) =>
            item?.permission?.includes("Jobs"),
          ),
        ),
      );
    } catch (error) {
      console.log(error);
    }
  };

  useEffect(() => {
    getAllUsers();
    getAllTemplates();
    //eslint-disable-next-line
  }, []);

  // Handle Add & remove Jobs
  // const handleCheckboxChange = (formData, isChecked) => {
  //   if (isChecked) {
  //     setJobs([...jobs, formData]);
  //   } else {
  //     setJobs(jobs.filter((job) => job.jobName !== formData.jobName));
  //   }
  // };
  const handleCheckboxChange = (formData, isChecked) => {
    if (isChecked) {
      setJobs((prevJobs) => [...prevJobs, formData]);
    } else {
      setJobs((prevJobs) =>
        prevJobs.filter((job) => job.jobName !== formData.jobName),
      );
    }
  };

  // Handle Update Value in Jobs
  const handleFormDataChange = (formData, setFormData, field, value) => {
    setFormData((prevData) => {
      const updatedData = { ...prevData, [field]: value };

      setJobs((prevJobs) => {
        const jobIndex = prevJobs.findIndex(
          (job) => job.jobName === updatedData.jobName,
        );
        if (jobIndex !== -1) {
          const updatedJobs = [...prevJobs];
          updatedJobs[jobIndex] = updatedData;
          return updatedJobs;
        }
        return prevJobs;
      });

      return updatedData;
    });
  };



    const isInvalid = (value) => submitted && !value?.trim();


  // helper – put it near isInvalid
const isPaidFeeInvalid = (value) => {
  if (!value?.trim()) return true;          // empty
  const num = Number(value);
  return isNaN(num) || num <= 0;            // 0 or negative / non-numeric
};





  //   Add Job
  const handleSubmit = async (e) => {
    e.preventDefault();

    setSubmitted(true);

    const payload = {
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
      ctPassword,
      pyeLogin,
      pyePassword,
      trLogin,
      trPassword,
      vatLogin,
      vatPassword,
      authCode,
      utr,
      personalCode,
      clientPaidFee,
      jobs,
    };

    const trimmedPayload = trimPayload(payload);

    if (
      !trimmedPayload.clientName.trim() ||
      !trimmedPayload.companyName.trim() ||
      !trimmedPayload.source.trim() ||
      !trimmedPayload.partner.trim() ||
      isPaidFeeInvalid(trimmedPayload.clientPaidFee)
    ) {
      return toast.error("Fill the required fields!");
    }

    if (jobs.length === 0) {
      return toast.error("At least one job is required!");
    }
    try {
      setLoading(true);
      const { data } = await axios.post(
        `${process.env.REACT_APP_API_URL}/api/v1/client/create/client/job`,
        trimmedPayload,
      );
      if (data) {
        allClientJobData();
        toast.success("Job added successfully!");
        setIsOpen(false);
      }
    } catch (error) {
      console.log(error);
      toast.error(error.response.data.message);
    } finally {
      setLoading(false);
      setSubmitted(false);
    }
  };

  //   Get Currect Date
  const getCurrentDate = () => {
    const date = new Date();
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0"); // Months are 0-based, so add 1
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  };

  // Set the current date when the component mounts
  useEffect(() => {
    const date = getCurrentDate();
    setCurrentDate(date);
  }, []);





  return (
    <div className="relative w-full sm:w-full lg:w-[95%] xl:w-[85%] 2xl:w-[80%] 3xl:w-[70%]    z-[50]  px-12 py-5 shadow-md shadow-black/25 rounded-xl bg-gray-200 hidden1   ">
      {/* <div className="w-full py-1 bg-orange-500/35 flex items-center justify-center">
        <img src="/logo.png" alt="Logo" className="h-[3rem] w-[8rem]" />
      </div> */}

      <button
        onClick={() => setIsOpen(false)}
        className="absolute top-0 translate-x-[50%] -translate-y-[50%] z-[9999] right-0 p-2 rounded-full bg-gray-500 shadow-md hover:shadow-lg transition-all duration-200 text-white  hover:bg-orange-500 outline-none"
        aria-label="Close Modal"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          className="w-6 h-6"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M6 18L18 6M6 6l12 12"
          />
        </svg>
      </button>

      <div className="flex flex-col gap-2">
        <div className="w-full"></div>
        <h1 className="text-lg font-medium my-3 w-full text-center py-2 px-4 rounded-md text-white bg-[#254e7f]">
          Add New Client
        </h1>

        <form
          className="w-full h-full flex flex-col gap-8 "
          onSubmit={handleSubmit}
        >
          <div className="w-full max-w-[1000px] mx-auto    h-full grid grid-cols-1 gap-6 sm:gap-4 sm:grid-cols-2 md:grid-cols-3 lg:[grid-template-columns:1fr_1fr_1.5fr_1fr] ">
            {/* 1 */}
            <div className=" flex flex-col gap-3  ">
              <h3 className="w-full h-[2.7rem] rounded-md text-white bg-[#254e7f] flex items-center justify-center text-[16px] sm:text-[18px] font-[300] ">
                Job Details
              </h3>
              <input
                type="text"
                placeholder="Client Name"
                className={`${style.input} ${
                  isInvalid(clientName) ? "border-red-500" : ""
                }`}
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
              />
              <input
                type="text"
                placeholder="Reg Number"
                className={`${style.input}`}
                value={regNumber}
                onChange={(e) => setRegNumber(e.target.value)}
              />
              <input
                type="text"
                placeholder="Company Name"
                className={`${style.input} ${
                  isInvalid(companyName) ? "border-red-500" : ""
                }`}
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
              />
              <input
                type="email"
                placeholder="Email"
                className={`${style.input}`}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />

              <input
                type="tel"
                placeholder="Phone Number"
                className={`${style.input}`}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
            {/* 2 */}
            <div className="flex flex-col gap-3">
              <h3 className="w-full h-[2.7rem] rounded-md text-white bg-[#254e7f] flex items-center justify-center text-[16px] sm:text-[18px] font-[300] ">
                Sales Details
              </h3>
              <input
                type="date"
                placeholder="Current Date"
                value={currentDate}
                onChange={(e) => setCurrentDate(e.target.value)}
                className={`${style.input}`}
              />
              <select
                className={`${style.input} h-[2.5rem] ${
                  isInvalid(source) ? "border-red-500" : ""
                }`}
                value={source}
                onChange={(e) => setSource(e.target.value)}
              >
                <option value="">Source</option>
                {sources?.map((s, i) => (
                  <option value={s} key={i}>
                    {s}
                  </option>
                ))}
              </select>

              <select
                className={`${style.input} h-[2.5rem] `}
                value={clientType}
                onChange={(e) => setClientType(e.target.value)}
              >
                <option value="">Client Type</option>
                {clients?.map((c, i) => (
                  <option value={c} key={i}>
                    {c}
                  </option>
                ))}
              </select>
              <select
                className={`${style.input} h-[2.5rem] ${
                  isInvalid(partner) ? "border-red-500" : ""
                }`}
                value={partner}
                onChange={(e) => setPartner(e.target.value)}
              >
                <option value="">Partner</option>
                {partners?.map((part, i) => (
                  <option value={part} key={i}>
                    {part}
                  </option>
                ))}
              </select>

              <div className="w-full flex items-center justify-between gap-2">
                <input
                    type="text"
                    placeholder="Paid Fee"
                    className={`${style.input} w-[50%] ${
                      isPaidFeeInvalid(clientPaidFee) && submitted ? "border-red-500" : ""
                    }`}
                    value={clientPaidFee}
                    onChange={(e) => setClientPaidFee(e.target.value)}
                  />

                <input
                  type="text"
                  placeholder="Hours"
                  className={`${style.input} w-[50%]`}
                  value={totalHours}
                  onChange={(e) => setTotalHours(e.target.value)}
                />
              </div>
            </div>
            {/* 3 */}
            <div className=" flex flex-col gap-3">
              <h3 className="w-full h-[2.7rem] rounded-md text-white bg-[#254e7f] flex items-center justify-center text-[16px] sm:text-[18px] font-[300] ">
                Login Information
              </h3>
              <div className="grid grid-cols-2 gap-1">
                <input
                  type="test"
                  placeholder="CT User"
                  className={`${style.input}`}
                  value={ctLogin}
                  onChange={(e) => setCtLogin(e.target.value)}
                />
                <input
                  type="test"
                  placeholder="CT Password"
                  className={`${style.input}`}
                  value={ctPassword}
                  onChange={(e) => setCtPassowrd(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-2 gap-1">
                <input
                  type="test"
                  placeholder="PYE User"
                  className={`${style.input}`}
                  value={pyeLogin}
                  onChange={(e) => setPyeLogin(e.target.value)}
                />
                <input
                  type="test"
                  placeholder="PYE Password"
                  className={`${style.input}`}
                  value={pyePassword}
                  onChange={(e) => setPyePassowrd(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-2 gap-1">
                <input
                  type="test"
                  placeholder="TR User"
                  className={`${style.input}`}
                  value={trLogin}
                  onChange={(e) => setTrLogin(e.target.value)}
                />
                <input
                  type="test"
                  placeholder="TR Password"
                  className={`${style.input}`}
                  value={trPassword}
                  onChange={(e) => setTrPassowrd(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-2 gap-1">
                <input
                  type="text"
                  placeholder="VAT User"
                  className={`${style.input}`}
                  value={vatLogin}
                  onChange={(e) => setVatLogin(e.target.value)}
                />
                <input
                  type="text"
                  placeholder="VAT Password"
                  className={`${style.input}`}
                  value={vatPassword}
                  onChange={(e) => setVatPassowrd(e.target.value)}
                />
              </div>
            </div>
            {/* 4 */}
            <div className="flex flex-col gap-3">
              <h3 className="w-full h-[2.7rem] rounded-md text-white bg-[#254e7f] flex items-center justify-center text-[16px] sm:text-[18px] font-[300] ">
                Tax Number
              </h3>
              <input
                type="text"
                placeholder="Authentication Code"
                className={`${style.input}`}
                value={authCode}
                onChange={(e) => setAuthCode(e.target.value)}
              />
              <input
                type="text"
                placeholder="UTR"
                className={`${style.input}`}
                value={utr}
                onChange={(e) => setUtr(e.target.value)}
              />
              <input
                type="text"
                placeholder="Country"
                className={`${style.input}`}
                value={country}
                onChange={(e) => setCountry(e.target.value)}
              />

              <input
                type="text"
                placeholder="Personal Code"
                className={`${style.input}`}
                value={personalCode}
                onChange={(e) => setPersonalCode(e.target.value)}
              />
            </div>
          </div>

          {/*---------- Jobs--------- */}
          <div className="flex flex-col gap-4 ">
            {/* Bookkeeping */}
            <div className="flex items-center gap-4">
              <label className="flex items-center space-x-2 w-full">
                <input
                  type="checkbox"
                  onChange={(e) =>
                    handleCheckboxChange(
                      clientBookKeepingFormData,
                      e.target.checked,
                    )
                  }
                  style={{ width: "18px", height: "18px" }}
                />
                <span className="font-medium w-[10rem] bg-gray-300 rounded-md py-[5px] px-[.6rem]">
                  {clientBookKeepingFormData.jobName}
                </span>
              </label>
              <div className="inputBox">
                <input
                  type="date"
                  placeholder="Year End"
                  value={clientBookKeepingFormData.yearEnd}
                  onChange={(e) =>
                    handleFormDataChange(
                      clientBookKeepingFormData,
                      setClientBookKeepingFormData,
                      "yearEnd",
                      e.target.value,
                    )
                  }
                  className={`${style.input} w-full `}
                />
                <span>Year End</span>
              </div>
              <div className="inputBox">
                <input
                  type="date"
                  placeholder="Job Deadline"
                  value={clientBookKeepingFormData.jobDeadline}
                  onChange={(e) =>
                    handleFormDataChange(
                      clientBookKeepingFormData,
                      setClientBookKeepingFormData,
                      "jobDeadline",
                      e.target.value,
                    )
                  }
                  className={`${style.input} w-full `}
                />
                <span>Deadline</span>
              </div>
              <div className="inputBox">
                <input
                  type="date"
                  placeholder="Work Deadline"
                  value={clientBookKeepingFormData.workDeadline}
                  onChange={(e) =>
                    handleFormDataChange(
                      clientBookKeepingFormData,
                      setClientBookKeepingFormData,
                      "workDeadline",
                      e.target.value,
                    )
                  }
                  className={`${style.input} w-full `}
                />
                <span>Job Date</span>
              </div>
              <div className="inputBox">
                <input
                  type="text"
                  placeholder="Hours"
                  value={clientBookKeepingFormData.hours}
                  onChange={(e) =>
                    handleFormDataChange(
                      clientBookKeepingFormData,
                      setClientBookKeepingFormData,
                      "hours",
                      e.target.value,
                    )
                  }
                  className={`${style.input} w-full `}
                />
              </div>
              <div className="inputBox ">
                <input
                  type="text"
                  placeholder="Fee"
                  value={clientBookKeepingFormData.fee}
                  onChange={(e) =>
                    handleFormDataChange(
                      clientBookKeepingFormData,
                      setClientBookKeepingFormData,
                      "fee",
                      e.target.value,
                    )
                  }
                  className={`${style.input} w-full ${
                    isJobSelected(jobs, clientBookKeepingFormData.jobName) &&
                    clientBookKeepingFormData.fee?.length <= 0
                      ? "placeholder-red-500 !border-red-500 "
                      : ""
                  }`}
                  required={isJobSelected(
                    jobs,
                    clientBookKeepingFormData.jobName,
                  )}
                />
              </div>

              <select
                value={clientBookKeepingFormData.jobHolder}
                onChange={(e) =>
                  handleFormDataChange(
                    clientBookKeepingFormData,
                    setClientBookKeepingFormData,
                    "jobHolder",
                    e.target.value,
                  )
                }
                className={`${style.input} w-full `}
              >
                <option value="">Assignee</option>
                {users.map((jh) => (
                  <option key={jh._id} value={jh.name}>
                    {jh.name}
                  </option>
                ))}
              </select>

              <select
                value={clientBookKeepingFormData.lead}
                onChange={(e) =>
                  handleFormDataChange(
                    clientBookKeepingFormData,
                    setClientBookKeepingFormData,
                    "lead",
                    e.target.value,
                  )
                }
                className={`${style.input} w-full ${
                  isJobSelected(jobs, clientBookKeepingFormData.jobName) &&
                  clientBookKeepingFormData.lead?.length <= 0
                    ? "!border-red-500 "
                    : ""
                }`}
                required={isJobSelected(
                  jobs,
                  clientBookKeepingFormData.jobName,
                )}
              >
                <option value="">Owner</option>
                {ownerList.map((lead) => (
                  <option key={lead._id} value={lead?.name}>
                    {lead?.name}
                  </option>
                ))}
              </select>

              <select
                value={clientBookKeepingFormData.leadUser}
                onChange={(e) =>
                  handleFormDataChange(
                    clientBookKeepingFormData,
                    setClientBookKeepingFormData,
                    "leadUser",
                    e.target.value,
                  )
                }
                className={`${style.input} w-full ${
                  isJobSelected(jobs, clientBookKeepingFormData.jobName) &&
                  clientBookKeepingFormData.leadUser?.length <= 0
                    ? "!border-red-500 "
                    : ""
                }`}
                required={isJobSelected(
                  jobs,
                  clientBookKeepingFormData.jobName,
                )}
              >
                <option value="">Lead</option>
                {leadList.map((lead) => (
                  <option key={lead._id} value={lead?.name}>
                    {lead?.name}
                  </option>
                ))}
              </select>

              <select
                value={clientBookKeepingFormData.jobStatus}
                onChange={(e) =>
                  handleFormDataChange(
                    clientBookKeepingFormData,
                    setClientBookKeepingFormData,
                    "jobStatus",
                    e.target.value,
                  )
                }
                className={`${style.input} w-full `}
              >
                <option value="">Job Status</option>
                {jobStatuses.map((el) => (
                  <option key={el} value={el}>
                    {el}
                  </option>
                ))}
              </select>

              <CompactSelect
                value={clientBookKeepingFormData.subtaskTemplate}
                onChange={(e) =>
                  handleFormDataChange(
                    clientBookKeepingFormData,
                    setClientBookKeepingFormData,
                    "subtaskTemplate",
                    e.target.value,
                  )
                }
                options={subtaskTemplates}
              />
            </div>

            {/* Payroll */}
            <div className="flex items-center gap-4">
              <label className="flex items-center space-x-2 w-full">
                <input
                  type="checkbox"
                  onChange={(e) =>
                    handleCheckboxChange(
                      clientPayRollFormData,
                      e.target.checked,
                    )
                  }
                  style={{ width: "18px", height: "18px" }}
                />
                <span className="font-medium w-[10rem] bg-gray-300 rounded-md py-[5px] px-[.6rem]">
                  {clientPayRollFormData.jobName}
                </span>
              </label>
              <div className="inputBox">
                <input
                  type="date"
                  placeholder="Year End"
                  value={clientPayRollFormData.yearEnd}
                  onChange={(e) =>
                    handleFormDataChange(
                      clientPayRollFormData,
                      setClientPayRollFormData,
                      "yearEnd",
                      e.target.value,
                    )
                  }
                  className={`${style.input} w-full `}
                />
                <span>Year End</span>
              </div>
              <div className="inputBox">
                <input
                  type="date"
                  placeholder="Job Deadline"
                  value={clientPayRollFormData.jobDeadline}
                  onChange={(e) =>
                    handleFormDataChange(
                      clientPayRollFormData,
                      setClientPayRollFormData,
                      "jobDeadline",
                      e.target.value,
                    )
                  }
                  className={`${style.input} w-full `}
                />
                <span>Deadline</span>
              </div>
              <div className="inputBox">
                <input
                  type="date"
                  placeholder="Work Deadline"
                  value={clientPayRollFormData.workDeadline}
                  onChange={(e) =>
                    handleFormDataChange(
                      clientPayRollFormData,
                      setClientPayRollFormData,
                      "workDeadline",
                      e.target.value,
                    )
                  }
                  className={`${style.input} w-full `}
                />
                <span>Job Date</span>
              </div>
              <div className="inputBox">
                <input
                  type="text"
                  placeholder="Hours"
                  value={clientPayRollFormData.hours}
                  onChange={(e) =>
                    handleFormDataChange(
                      clientPayRollFormData,
                      setClientPayRollFormData,
                      "hours",
                      e.target.value,
                    )
                  }
                  className={`${style.input} w-full `}
                />
              </div>
              <div className="inputBox">
                <input
                  type="text"
                  placeholder="Fee"
                  value={clientPayRollFormData.fee}
                  onChange={(e) =>
                    handleFormDataChange(
                      clientPayRollFormData,
                      setClientPayRollFormData,
                      "fee",
                      e.target.value,
                    )
                  }
                  className={`${style.input} w-full ${
                    isJobSelected(jobs, clientPayRollFormData.jobName) &&
                    clientPayRollFormData.fee?.length <= 0
                      ? "placeholder-red-500 !border-red-500 "
                      : ""
                  }`}
                  required={isJobSelected(jobs, clientPayRollFormData.jobName)}
                />
              </div>

              <select
                value={clientPayRollFormData.jobHolder}
                onChange={(e) =>
                  handleFormDataChange(
                    clientPayRollFormData,
                    setClientPayRollFormData,
                    "jobHolder",
                    e.target.value,
                  )
                }
                className={`${style.input} w-full `}
              >
                <option value="">Assignee</option>
                {users.map((jh) => (
                  <option key={jh._id} value={jh.name}>
                    {jh.name}
                  </option>
                ))}
              </select>

              <select
                value={clientPayRollFormData.lead}
                onChange={(e) =>
                  handleFormDataChange(
                    clientPayRollFormData,
                    setClientPayRollFormData,
                    "lead",
                    e.target.value,
                  )
                }
                className={`${style.input} w-full ${
                  isJobSelected(jobs, clientPayRollFormData.jobName) &&
                  clientPayRollFormData.lead?.length <= 0
                    ? "!border-red-500 "
                    : ""
                }`}
                required={isJobSelected(jobs, clientPayRollFormData.jobName)}
              >
                <option value="">Owner</option>
                {ownerList.map((lead) => (
                  <option key={lead._id} value={lead?.name}>
                    {lead?.name}
                  </option>
                ))}
              </select>

              <select
                value={clientPayRollFormData.leadUser}
                onChange={(e) =>
                  handleFormDataChange(
                    clientPayRollFormData,
                    setClientPayRollFormData,
                    "leadUser",
                    e.target.value,
                  )
                }
                className={`${style.input} w-full ${
                  isJobSelected(jobs, clientPayRollFormData.jobName) &&
                  clientPayRollFormData.leadUser?.length <= 0
                    ? "!border-red-500 "
                    : ""
                }`}
                required={isJobSelected(jobs, clientPayRollFormData.jobName)}
              >
                <option value="">Lead</option>
                {leadList.map((lead) => (
                  <option key={lead._id} value={lead?.name}>
                    {lead?.name}
                  </option>
                ))}
              </select>

              <select
                value={clientPayRollFormData.jobStatus}
                onChange={(e) =>
                  handleFormDataChange(
                    clientPayRollFormData,
                    setClientPayRollFormData,
                    "jobStatus",
                    e.target.value,
                  )
                }
                className={`${style.input} w-full `}
              >
                <option value="">Job Status</option>
                {jobStatuses.map((el) => (
                  <option key={el} value={el}>
                    {el}
                  </option>
                ))}
              </select>

              <CompactSelect
                value={clientPayRollFormData.subtaskTemplate}
                onChange={(e) =>
                  handleFormDataChange(
                    clientPayRollFormData,
                    setClientPayRollFormData,
                    "subtaskTemplate",
                    e.target.value,
                  )
                }
                options={subtaskTemplates}
              />
            </div>

            {/* VAT Return */}
            <div className="flex items-center gap-4">
              <label className="flex items-center space-x-2 w-full">
                <input
                  type="checkbox"
                  onChange={(e) =>
                    handleCheckboxChange(
                      clientVatReturnFormData,
                      e.target.checked,
                    )
                  }
                  style={{ width: "18px", height: "18px" }}
                />
                <span className="font-medium w-[10rem] bg-gray-300 rounded-md py-[5px] px-[.6rem]">
                  {clientVatReturnFormData.jobName}
                </span>
              </label>
              <div className="inputBox">
                <input
                  type="date"
                  placeholder="Year End"
                  value={clientVatReturnFormData.yearEnd}
                  onChange={(e) =>
                    handleFormDataChange(
                      clientVatReturnFormData,
                      setClientVatReturnFormData,
                      "yearEnd",
                      e.target.value,
                    )
                  }
                  className={`${style.input} w-full `}
                />
                <span>Year End</span>
              </div>
              <div className="inputBox">
                <input
                  type="date"
                  placeholder="Job Deadline"
                  value={clientVatReturnFormData.jobDeadline}
                  onChange={(e) =>
                    handleFormDataChange(
                      clientVatReturnFormData,
                      setClientVatReturnFormData,
                      "jobDeadline",
                      e.target.value,
                    )
                  }
                  className={`${style.input} w-full `}
                />
                <span>Deadline</span>
              </div>
              <div className="inputBox">
                <input
                  type="date"
                  placeholder="Work Deadline"
                  value={clientVatReturnFormData.workDeadline}
                  onChange={(e) =>
                    handleFormDataChange(
                      clientVatReturnFormData,
                      setClientVatReturnFormData,
                      "workDeadline",
                      e.target.value,
                    )
                  }
                  className={`${style.input} w-full `}
                />
                <span>Job Date</span>
              </div>
              <div className="inputBox">
                <input
                  type="text"
                  placeholder="Hours"
                  value={clientVatReturnFormData.hours}
                  onChange={(e) =>
                    handleFormDataChange(
                      clientVatReturnFormData,
                      setClientVatReturnFormData,
                      "hours",
                      e.target.value,
                    )
                  }
                  className={`${style.input} w-full `}
                />
              </div>
              <div className="inputBox">
                <input
                  type="text"
                  placeholder="Fee"
                  value={clientVatReturnFormData.fee}
                  onChange={(e) =>
                    handleFormDataChange(
                      clientVatReturnFormData,
                      setClientVatReturnFormData,
                      "fee",
                      e.target.value,
                    )
                  }
                  className={`${style.input} w-full ${
                    isJobSelected(jobs, clientVatReturnFormData.jobName) &&
                    clientVatReturnFormData.fee?.length <= 0
                      ? "placeholder-red-500 !border-red-500 "
                      : ""
                  }`}
                  required={isJobSelected(
                    jobs,
                    clientVatReturnFormData.jobName,
                  )}
                />
              </div>

              <select
                value={clientVatReturnFormData.jobHolder}
                onChange={(e) =>
                  handleFormDataChange(
                    clientVatReturnFormData,
                    setClientVatReturnFormData,
                    "jobHolder",
                    e.target.value,
                  )
                }
                className={`${style.input} w-full `}
              >
                <option value="">Assignee</option>
                {users.map((jh) => (
                  <option key={jh._id} value={jh.name}>
                    {jh.name}
                  </option>
                ))}
              </select>

              <select
                value={clientVatReturnFormData.lead}
                onChange={(e) =>
                  handleFormDataChange(
                    clientVatReturnFormData,
                    setClientVatReturnFormData,
                    "lead",
                    e.target.value,
                  )
                }
                className={`${style.input} w-full ${
                  isJobSelected(jobs, clientVatReturnFormData.jobName) &&
                  clientVatReturnFormData.lead?.length <= 0
                    ? "!border-red-500 "
                    : ""
                }`}
                required={isJobSelected(jobs, clientVatReturnFormData.jobName)}
              >
                <option value="">Owner</option>
                {ownerList.map((lead) => (
                  <option key={lead._id} value={lead?.name}>
                    {lead?.name}
                  </option>
                ))}
              </select>

              <select
                value={clientVatReturnFormData.leadUser}
                onChange={(e) =>
                  handleFormDataChange(
                    clientVatReturnFormData,
                    setClientVatReturnFormData,
                    "leadUser",
                    e.target.value,
                  )
                }
                className={`${style.input} w-full ${
                  isJobSelected(jobs, clientVatReturnFormData.jobName) &&
                  clientVatReturnFormData.leadUser?.length <= 0
                    ? "!border-red-500 "
                    : ""
                }`}
                required={isJobSelected(jobs, clientVatReturnFormData.jobName)}
              >
                <option value="">Lead</option>
                {leadList.map((lead) => (
                  <option key={lead._id} value={lead?.name}>
                    {lead?.name}
                  </option>
                ))}
              </select>

              <select
                value={clientVatReturnFormData.jobStatus}
                onChange={(e) =>
                  handleFormDataChange(
                    clientVatReturnFormData,
                    setClientVatReturnFormData,
                    "jobStatus",
                    e.target.value,
                  )
                }
                className={`${style.input} w-full `}
              >
                <option value="">Job Status</option>
                {jobStatuses.map((el) => (
                  <option key={el} value={el}>
                    {el}
                  </option>
                ))}
              </select>

              <CompactSelect
                value={clientVatReturnFormData.subtaskTemplate}
                onChange={(e) =>
                  handleFormDataChange(
                    clientVatReturnFormData,
                    setClientVatReturnFormData,
                    "subtaskTemplate",
                    e.target.value,
                  )
                }
                options={subtaskTemplates}
              />
            </div>
            {/* 4 */}
            <div className="flex items-center gap-4">
              <label className="flex items-center space-x-2 w-full">
                <input
                  type="checkbox"
                  onChange={(e) =>
                    handleCheckboxChange(
                      clientPersonalTaxFormData,
                      e.target.checked,
                    )
                  }
                  style={{ width: "18px", height: "18px" }}
                />
                <span className="font-medium w-[10rem] bg-gray-300 rounded-md py-[5px] px-[.6rem]">
                  {clientPersonalTaxFormData.jobName}
                </span>
              </label>
              <div className="inputBox">
                <input
                  type="date"
                  placeholder="Year End"
                  value={clientPersonalTaxFormData.yearEnd}
                  onChange={(e) =>
                    handleFormDataChange(
                      clientPersonalTaxFormData,
                      setClientPersonalTaxFormData,
                      "yearEnd",
                      e.target.value,
                    )
                  }
                  className={`${style.input} w-full `}
                />
                <span>Year End</span>
              </div>
              <div className="inputBox">
                <input
                  type="date"
                  placeholder="Job Deadline"
                  value={clientPersonalTaxFormData.jobDeadline}
                  onChange={(e) =>
                    handleFormDataChange(
                      clientPersonalTaxFormData,
                      setClientPersonalTaxFormData,
                      "jobDeadline",
                      e.target.value,
                    )
                  }
                  className={`${style.input} w-full `}
                />
                <span>Deadline</span>
              </div>
              <div className="inputBox">
                <input
                  type="date"
                  placeholder="Work Deadline"
                  value={clientPersonalTaxFormData.workDeadline}
                  onChange={(e) =>
                    handleFormDataChange(
                      clientPersonalTaxFormData,
                      setClientPersonalTaxFormData,
                      "workDeadline",
                      e.target.value,
                    )
                  }
                  className={`${style.input} w-full `}
                />
                <span>Job Date</span>
              </div>
              <div className="inputBox">
                <input
                  type="text"
                  placeholder="Hours"
                  value={clientPersonalTaxFormData.hours}
                  onChange={(e) =>
                    handleFormDataChange(
                      clientPersonalTaxFormData,
                      setClientPersonalTaxFormData,
                      "hours",
                      e.target.value,
                    )
                  }
                  className={`${style.input} w-full `}
                />
              </div>
              <div className="inputBox">
                <input
                  type="text"
                  placeholder="Fee"
                  value={clientPersonalTaxFormData.fee}
                  onChange={(e) =>
                    handleFormDataChange(
                      clientPersonalTaxFormData,
                      setClientPersonalTaxFormData,
                      "fee",
                      e.target.value,
                    )
                  }
                  className={`${style.input} w-full ${
                    isJobSelected(jobs, clientPersonalTaxFormData.jobName) &&
                    clientPersonalTaxFormData.fee?.length <= 0
                      ? "placeholder-red-500 !border-red-500 "
                      : ""
                  }`}
                  required={isJobSelected(
                    jobs,
                    clientPersonalTaxFormData.jobName,
                  )}
                />
              </div>

              <select
                value={clientPersonalTaxFormData.jobHolder}
                onChange={(e) =>
                  handleFormDataChange(
                    clientPersonalTaxFormData,
                    setClientPersonalTaxFormData,
                    "jobHolder",
                    e.target.value,
                  )
                }
                className={`${style.input} w-full `}
              >
                <option value="">Assignee</option>
                {users.map((jh) => (
                  <option key={jh._id} value={jh.name}>
                    {jh.name}
                  </option>
                ))}
              </select>

              <select
                value={clientPersonalTaxFormData.lead}
                onChange={(e) =>
                  handleFormDataChange(
                    clientPersonalTaxFormData,
                    setClientPersonalTaxFormData,
                    "lead",
                    e.target.value,
                  )
                }
                className={`${style.input} w-full ${
                  isJobSelected(jobs, clientPersonalTaxFormData.jobName) &&
                  clientPersonalTaxFormData.lead?.length <= 0
                    ? "!border-red-500 "
                    : ""
                }`}
                required={isJobSelected(
                  jobs,
                  clientPersonalTaxFormData.jobName,
                )}
              >
                <option value="">Owner</option>
                {ownerList.map((lead) => (
                  <option key={lead._id} value={lead?.name}>
                    {lead?.name}
                  </option>
                ))}
              </select>

              <select
                value={clientPersonalTaxFormData.leadUser}
                onChange={(e) =>
                  handleFormDataChange(
                    clientPersonalTaxFormData,
                    setClientPersonalTaxFormData,
                    "leadUser",
                    e.target.value,
                  )
                }
                className={`${style.input} w-full ${
                  isJobSelected(jobs, clientPersonalTaxFormData.jobName) &&
                  clientPersonalTaxFormData.leadUser?.length <= 0
                    ? "!border-red-500 "
                    : ""
                }`}
                required={isJobSelected(
                  jobs,
                  clientPersonalTaxFormData.jobName,
                )}
              >
                <option value="">Lead</option>
                {leadList.map((lead) => (
                  <option key={lead._id} value={lead?.name}>
                    {lead?.name}
                  </option>
                ))}
              </select>

              <select
                value={clientPersonalTaxFormData.jobStatus}
                onChange={(e) =>
                  handleFormDataChange(
                    clientPersonalTaxFormData,
                    setClientPersonalTaxFormData,
                    "jobStatus",
                    e.target.value,
                  )
                }
                className={`${style.input} w-full `}
              >
                <option value="">Job Status</option>
                {jobStatuses.map((el) => (
                  <option key={el} value={el}>
                    {el}
                  </option>
                ))}
              </select>

              <CompactSelect
                value={clientPersonalTaxFormData.subtaskTemplate}
                onChange={(e) =>
                  handleFormDataChange(
                    clientPersonalTaxFormData,
                    setClientPersonalTaxFormData,
                    "subtaskTemplate",
                    e.target.value,
                  )
                }
                options={subtaskTemplates}
              />
            </div>
            {/* 5 */}
            <div className="flex items-center gap-4">
              <label className="flex items-center space-x-2 w-full">
                <input
                  type="checkbox"
                  onChange={(e) =>
                    handleCheckboxChange(
                      clientAccountsFormData,
                      e.target.checked,
                    )
                  }
                  style={{ width: "18px", height: "18px" }}
                />
                <span className="font-medium w-[10rem] bg-gray-300 rounded-md py-[5px] px-[.6rem]">
                  {clientAccountsFormData.jobName}
                </span>
              </label>
              <div className="inputBox">
                <input
                  type="date"
                  placeholder="Year End"
                  value={clientAccountsFormData.yearEnd}
                  onChange={(e) =>
                    handleFormDataChange(
                      clientAccountsFormData,
                      setClientAccountsFormData,
                      "yearEnd",
                      e.target.value,
                    )
                  }
                  className={`${style.input} w-full `}
                />
                <span>Year End</span>
              </div>
              <div className="inputBox">
                <input
                  type="date"
                  placeholder="Job Deadline"
                  value={clientAccountsFormData.jobDeadline}
                  onChange={(e) =>
                    handleFormDataChange(
                      clientAccountsFormData,
                      setClientAccountsFormData,
                      "jobDeadline",
                      e.target.value,
                    )
                  }
                  className={`${style.input} w-full `}
                />
                <span>Deadline</span>
              </div>
              <div className="inputBox">
                <input
                  type="date"
                  placeholder="Work Deadline"
                  value={clientAccountsFormData.workDeadline}
                  onChange={(e) =>
                    handleFormDataChange(
                      clientAccountsFormData,
                      setClientAccountsFormData,
                      "workDeadline",
                      e.target.value,
                    )
                  }
                  className={`${style.input} w-full `}
                />
                <span>Job Date</span>
              </div>
              <div className="inputBox">
                <input
                  type="text"
                  placeholder="Hours"
                  value={clientAccountsFormData.hours}
                  onChange={(e) =>
                    handleFormDataChange(
                      clientAccountsFormData,
                      setClientAccountsFormData,
                      "hours",
                      e.target.value,
                    )
                  }
                  className={`${style.input} w-full `}
                />
              </div>
              <div className="inputBox">
                <input
                  type="text"
                  placeholder="Fee"
                  value={clientAccountsFormData.fee}
                  onChange={(e) =>
                    handleFormDataChange(
                      clientAccountsFormData,
                      setClientAccountsFormData,
                      "fee",
                      e.target.value,
                    )
                  }
                  className={`${style.input} w-full ${
                    isJobSelected(jobs, clientAccountsFormData.jobName) &&
                    clientAccountsFormData.fee?.length <= 0
                      ? "placeholder-red-500 !border-red-500 "
                      : ""
                  }`}
                  required={isJobSelected(jobs, clientAccountsFormData.jobName)}
                />
              </div>

              <select
                value={clientAccountsFormData.jobHolder}
                onChange={(e) =>
                  handleFormDataChange(
                    clientAccountsFormData,
                    setClientAccountsFormData,
                    "jobHolder",
                    e.target.value,
                  )
                }
                className={`${style.input} w-full `}
              >
                <option value="">Assignee</option>
                {users.map((jh) => (
                  <option key={jh._id} value={jh.name}>
                    {jh.name}
                  </option>
                ))}
              </select>

              <select
                value={clientAccountsFormData.lead}
                onChange={(e) =>
                  handleFormDataChange(
                    clientAccountsFormData,
                    setClientAccountsFormData,
                    "lead",
                    e.target.value,
                  )
                }
                className={`${style.input} w-full ${
                  isJobSelected(jobs, clientAccountsFormData.jobName) &&
                  clientAccountsFormData.lead?.length <= 0
                    ? "!border-red-500 "
                    : ""
                }`}
                required={isJobSelected(jobs, clientAccountsFormData.jobName)}
              >
                <option value="">Owner</option>
                {ownerList.map((lead) => (
                  <option key={lead._id} value={lead?.name}>
                    {lead?.name}
                  </option>
                ))}
              </select>

              <select
                value={clientAccountsFormData.leadUser}
                onChange={(e) =>
                  handleFormDataChange(
                    clientAccountsFormData,
                    setClientAccountsFormData,
                    "leadUser",
                    e.target.value,
                  )
                }
                className={`${style.input} w-full ${
                  isJobSelected(jobs, clientAccountsFormData.jobName) &&
                  clientAccountsFormData.leadUser?.length <= 0
                    ? "!border-red-500 "
                    : ""
                }`}
                required={isJobSelected(jobs, clientAccountsFormData.jobName)}
              >
                <option value="">Lead</option>
                {leadList.map((lead) => (
                  <option key={lead._id} value={lead?.name}>
                    {lead?.name}
                  </option>
                ))}
              </select>

              <select
                value={clientAccountsFormData.jobStatus}
                onChange={(e) =>
                  handleFormDataChange(
                    clientAccountsFormData,
                    setClientAccountsFormData,
                    "jobStatus",
                    e.target.value,
                  )
                }
                className={`${style.input} w-full `}
              >
                <option value="">Job Status</option>
                {jobStatuses.map((el) => (
                  <option key={el} value={el}>
                    {el}
                  </option>
                ))}
              </select>

              <CompactSelect
                value={clientAccountsFormData.subtaskTemplate}
                onChange={(e) =>
                  handleFormDataChange(
                    clientAccountsFormData,
                    setClientAccountsFormData,
                    "subtaskTemplate",
                    e.target.value,
                  )
                }
                options={subtaskTemplates}
              />
            </div>
            {/* 6 */}
            <div className="flex items-center gap-4">
              <label className="flex items-center space-x-2 w-full">
                <input
                  type="checkbox"
                  onChange={(e) =>
                    handleCheckboxChange(
                      clientCompanySecFormData,
                      e.target.checked,
                    )
                  }
                  style={{ width: "18px", height: "18px" }}
                />
                <span className="font-medium w-[10rem] bg-gray-300 rounded-md py-[5px] px-[.6rem]">
                  {clientCompanySecFormData.jobName}
                </span>
              </label>
              <div className="inputBox">
                <input
                  type="date"
                  placeholder="Year End"
                  value={clientCompanySecFormData.yearEnd}
                  onChange={(e) =>
                    handleFormDataChange(
                      clientCompanySecFormData,
                      setClientCompanySecFormData,
                      "yearEnd",
                      e.target.value,
                    )
                  }
                  className={`${style.input} w-full `}
                />
                <span>Year End</span>
              </div>
              <div className="inputBox">
                <input
                  type="date"
                  placeholder="Job Deadline"
                  value={clientCompanySecFormData.jobDeadline}
                  onChange={(e) =>
                    handleFormDataChange(
                      clientCompanySecFormData,
                      setClientCompanySecFormData,
                      "jobDeadline",
                      e.target.value,
                    )
                  }
                  className={`${style.input} w-full `}
                />
                <span>Deadline</span>
              </div>
              <div className="inputBox">
                <input
                  type="date"
                  placeholder="Work Deadline"
                  value={clientCompanySecFormData.workDeadline}
                  onChange={(e) =>
                    handleFormDataChange(
                      clientCompanySecFormData,
                      setClientCompanySecFormData,
                      "workDeadline",
                      e.target.value,
                    )
                  }
                  className={`${style.input} w-full `}
                />
                <span>Job Date</span>
              </div>
              <div className="inputBox">
                <input
                  type="text"
                  placeholder="Hours"
                  value={clientCompanySecFormData.hours}
                  onChange={(e) =>
                    handleFormDataChange(
                      clientCompanySecFormData,
                      setClientCompanySecFormData,
                      "hours",
                      e.target.value,
                    )
                  }
                  className={`${style.input} w-full `}
                />
              </div>
              <div className="inputBox">
                <input
                  type="text"
                  placeholder="Fee"
                  value={clientCompanySecFormData.fee}
                  onChange={(e) =>
                    handleFormDataChange(
                      clientCompanySecFormData,
                      setClientCompanySecFormData,
                      "fee",
                      e.target.value,
                    )
                  }
                  className={`${style.input} w-full ${
                    isJobSelected(jobs, clientCompanySecFormData.jobName) &&
                    clientCompanySecFormData.fee?.length <= 0
                      ? "placeholder-red-500 !border-red-500 "
                      : ""
                  }`}
                  required={isJobSelected(
                    jobs,
                    clientCompanySecFormData.jobName,
                  )}
                />
              </div>

              <select
                value={clientCompanySecFormData.jobHolder}
                onChange={(e) =>
                  handleFormDataChange(
                    clientCompanySecFormData,
                    setClientCompanySecFormData,
                    "jobHolder",
                    e.target.value,
                  )
                }
                className={`${style.input} w-full `}
              >
                <option value="">Assignee</option>
                {users.map((jh) => (
                  <option key={jh._id} value={jh.name}>
                    {jh.name}
                  </option>
                ))}
              </select>

              <select
                value={clientCompanySecFormData.lead}
                onChange={(e) =>
                  handleFormDataChange(
                    clientCompanySecFormData,
                    setClientCompanySecFormData,
                    "lead",
                    e.target.value,
                  )
                }
                className={`${style.input} w-full ${
                  isJobSelected(jobs, clientCompanySecFormData.jobName) &&
                  clientCompanySecFormData.lead?.length <= 0
                    ? "!border-red-500 "
                    : ""
                }`}
                required={isJobSelected(jobs, clientCompanySecFormData.jobName)}
              >
                <option value="">Owner</option>
                {ownerList.map((lead) => (
                  <option key={lead._id} value={lead?.name}>
                    {lead?.name}
                  </option>
                ))}
              </select>

              <select
                value={clientCompanySecFormData.leadUser}
                onChange={(e) =>
                  handleFormDataChange(
                    clientCompanySecFormData,
                    setClientCompanySecFormData,
                    "leadUser",
                    e.target.value,
                  )
                }
                className={`${style.input} w-full ${
                  isJobSelected(jobs, clientCompanySecFormData.jobName) &&
                  clientCompanySecFormData.leadUser?.length <= 0
                    ? "!border-red-500 "
                    : ""
                }`}
                required={isJobSelected(jobs, clientCompanySecFormData.jobName)}
              >
                <option value="">Lead</option>
                {leadList.map((lead) => (
                  <option key={lead._id} value={lead?.name}>
                    {lead?.name}
                  </option>
                ))}
              </select>

              <select
                value={clientCompanySecFormData.jobStatus}
                onChange={(e) =>
                  handleFormDataChange(
                    clientAccountsFormData,
                    setClientCompanySecFormData,
                    "jobStatus",
                    e.target.value,
                  )
                }
                className={`${style.input} w-full `}
              >
                <option value="">Job Status</option>
                {jobStatuses.map((el) => (
                  <option key={el} value={el}>
                    {el}
                  </option>
                ))}
              </select>

              <CompactSelect
                value={clientCompanySecFormData.subtaskTemplate}
                onChange={(e) =>
                  handleFormDataChange(
                    clientCompanySecFormData,
                    setClientCompanySecFormData,
                    "subtaskTemplate",
                    e.target.value,
                  )
                }
                options={subtaskTemplates}
              />
            </div>
            {/* 7 */}
            <div className="flex items-center gap-4">
              <label className="flex items-center space-x-2 w-full">
                <input
                  type="checkbox"
                  onChange={(e) =>
                    handleCheckboxChange(
                      clientAddressFormData,
                      e.target.checked,
                    )
                  }
                  style={{ width: "18px", height: "18px" }}
                />
                <span className="font-medium w-[10rem] bg-gray-300 rounded-md py-[5px] px-[.6rem]">
                  {clientAddressFormData.jobName}
                </span>
              </label>
              <div className="inputBox">
                <input
                  type="date"
                  placeholder="Year End"
                  value={clientAddressFormData.yearEnd}
                  onChange={(e) =>
                    handleFormDataChange(
                      clientAddressFormData,
                      setClientAddressFormData,
                      "yearEnd",
                      e.target.value,
                    )
                  }
                  className={`${style.input} w-full `}
                />
                <span>Year End</span>
              </div>
              <div className="inputBox">
                <input
                  type="date"
                  placeholder="Job Deadline"
                  value={clientAddressFormData.jobDeadline}
                  onChange={(e) =>
                    handleFormDataChange(
                      clientAddressFormData,
                      setClientAddressFormData,
                      "jobDeadline",
                      e.target.value,
                    )
                  }
                  className={`${style.input} w-full `}
                />
                <span>Deadline</span>
              </div>
              <div className="inputBox">
                <input
                  type="date"
                  placeholder="Work Deadline"
                  value={clientAddressFormData.workDeadline}
                  onChange={(e) =>
                    handleFormDataChange(
                      clientAddressFormData,
                      setClientAddressFormData,
                      "workDeadline",
                      e.target.value,
                    )
                  }
                  className={`${style.input} w-full `}
                />
                <span>Job Date</span>
              </div>
              <div className="inputBox">
                <input
                  type="text"
                  placeholder="Hours"
                  value={clientAddressFormData.hours}
                  onChange={(e) =>
                    handleFormDataChange(
                      clientAddressFormData,
                      setClientAddressFormData,
                      "hours",
                      e.target.value,
                    )
                  }
                  className={`${style.input} w-full `}
                />
              </div>
              <div className="inputBox">
                <input
                  type="text"
                  placeholder="Fee"
                  value={clientAddressFormData.fee}
                  onChange={(e) =>
                    handleFormDataChange(
                      clientAddressFormData,
                      setClientAddressFormData,
                      "fee",
                      e.target.value,
                    )
                  }
                  className={`${style.input} w-full ${
                    isJobSelected(jobs, clientAddressFormData.jobName) &&
                    clientAddressFormData.fee?.length <= 0
                      ? "placeholder-red-500 !border-red-500 "
                      : ""
                  }`}
                  required={isJobSelected(jobs, clientAddressFormData.jobName)}
                />
              </div>

              <select
                value={clientAddressFormData.jobHolder}
                onChange={(e) =>
                  handleFormDataChange(
                    clientAddressFormData,
                    setClientAddressFormData,
                    "jobHolder",
                    e.target.value,
                  )
                }
                className={`${style.input} w-full `}
              >
                <option value="">Assignee</option>
                {users.map((jh) => (
                  <option key={jh._id} value={jh.name}>
                    {jh.name}
                  </option>
                ))}
              </select>

              <select
                value={clientAddressFormData.lead}
                onChange={(e) =>
                  handleFormDataChange(
                    clientAddressFormData,
                    setClientAddressFormData,
                    "lead",
                    e.target.value,
                  )
                }
                className={`${style.input} w-full ${
                  isJobSelected(jobs, clientAddressFormData.jobName) &&
                  clientAddressFormData.lead?.length <= 0
                    ? "!border-red-500 "
                    : ""
                }`}
                required={isJobSelected(jobs, clientAddressFormData.jobName)}
              >
                <option value="">Owner</option>
                {ownerList.map((lead) => (
                  <option key={lead._id} value={lead?.name}>
                    {lead?.name}
                  </option>
                ))}
              </select>

              <select
                value={clientAddressFormData.leadUser}
                onChange={(e) =>
                  handleFormDataChange(
                    clientAddressFormData,
                    setClientAddressFormData,
                    "leadUser",
                    e.target.value,
                  )
                }
                className={`${style.input} w-full ${
                  isJobSelected(jobs, clientAddressFormData.jobName) &&
                  clientAddressFormData.leadUser?.length <= 0
                    ? "!border-red-500 "
                    : ""
                }`}
                required={isJobSelected(jobs, clientAddressFormData.jobName)}
              >
                <option value="">Lead</option>
                {leadList.map((lead) => (
                  <option key={lead._id} value={lead?.name}>
                    {lead?.name}
                  </option>
                ))}
              </select>

              <select
                value={clientAddressFormData.jobStatus}
                onChange={(e) =>
                  handleFormDataChange(
                    clientAddressFormData,
                    setClientAddressFormData,
                    "jobStatus",
                    e.target.value,
                  )
                }
                className={`${style.input} w-full `}
              >
                <option value="">Job Status</option>
                {jobStatuses.map((el) => (
                  <option key={el} value={el}>
                    {el}
                  </option>
                ))}
              </select>

              <CompactSelect
                value={clientAddressFormData.subtaskTemplate}
                onChange={(e) =>
                  handleFormDataChange(
                    clientAddressFormData,
                    setClientAddressFormData,
                    "subtaskTemplate",
                    e.target.value,
                  )
                }
                options={subtaskTemplates}
              />
            </div>
          </div>
          {/*  */}
          <div className="flex items-center justify-end pb-6">
            <button
              disabled={loading}
              className={`${style.btn} ${loading && "cursor-not-allowed"}`}
            >
              {loading ? (
                <BiLoaderCircle className="h-5 w-5 animate-spin" />
              ) : (
                "Create"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
