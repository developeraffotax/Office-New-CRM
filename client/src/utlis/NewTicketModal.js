import React, { useEffect, useState } from "react";
import { IoClose } from "react-icons/io5";

import axios from "axios";
import toast from "react-hot-toast";
import Select from "react-select";

import { TbLoader2 } from "react-icons/tb";
import { RiUploadCloud2Fill } from "react-icons/ri";
import { style } from "./CommonStyle";
import CustomEditor from "./CustomEditor";
import { useSelector } from "react-redux";
import {
  filterOption,
  HighlightedOption,
  sortOptions,
} from "../components/Tickets/HighlightedOption";
import { hasPermission, hasSubrole, isAdmin } from "./checkPermission";
import { useEscapeKey } from "./useEscapeKey";
import { brandToCompany } from "./brandToCompany";

export default function NewTicketModal({
  setShowSendModal,
  clientIdFromProps,

  clientCompanyName,
  clientEmail,

  clientName,
  companyName,
}) {
  const auth = useSelector((state) => state.auth.auth);
  const [company, setCompany] = useState("Affotax");
  const [clientId, setClientId] = useState(clientIdFromProps || "");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [templates, setTemplates] = useState([]);
  const [jobData, setJobData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [files, setFiles] = useState([]);
  const [type, setType] = useState("client");
  const [email, setEmail] = useState("");

  const [users, setUsers] = useState([]);
  const [jobHolder, setJobHolder] = useState("");

  const [access, setAccess] = useState([]);
  const [isFetching, setIsFetching] = useState(false);

  const [inputValue, setInputValue] = useState("");

  const [trustPilotBcc, setTrustPilotBcc] = useState(false);

  useEscapeKey(() => setShowSendModal(false));

  useEffect(() => {
    if (clientEmail) {
      setType("manual");
      setEmail(clientEmail);
    }
  }, []);

  console.error("AUTH IS💕❣❣❣❣❣❣💔💔🤍💓", auth);

  const getAllUsers = async () => {
    try {
      const { data } = await axios.get(
        `${process.env.REACT_APP_API_URL}/api/v1/user/get_all/users`
      );
      setUsers(
        data?.users?.filter((user) =>
          user.role?.access?.some((item) =>
            item?.permission?.includes("Tickets")
          )
        ) || []
      );
    } catch (error) {
      console.log(error);
    }
  };

  useEffect(() => {
    getAllUsers();
    //eslint-disable-next-line
  }, []);

  useEffect(() => {
    const getClientId = async (companyName) => {
      try {
        setIsFetching(true);
        const { data } = await axios.get(
          `${
            process.env.REACT_APP_API_URL
          }/api/v1/client/search?companyName=${encodeURIComponent(companyName)}`
        );

        if (data) {
          setClientId(data.client._id);
        }
      } catch (error) {
        console.log(error);
        toast.error(
          error?.response?.data?.message || "Error in getting client ID"
        );
      } finally {
        setIsFetching(false);
      }
    };

    if (clientCompanyName) {
      getClientId(clientCompanyName);
    }
  }, [clientCompanyName]);

  // Get Auth Access
  useEffect(() => {
    if (auth.user) {
      const filterAccess = auth.user.role.access
        .filter((role) => role.permission === "Tickets")
        .flatMap((jobRole) => jobRole.subRoles);

      setAccess(filterAccess);
    }
  }, [auth]);

  const allClientJobData = async () => {
    try {
      const { data } = await axios.get(
        `${process.env.REACT_APP_API_URL}/api/v1/client/tickets/clients`
      );
      if (data) {
        setJobData(data?.clients);
      }
    } catch (error) {
      console.log(error);
      toast.error(error?.response?.data?.message || "Error in client Jobs");
    }
  };

  useEffect(() => {
    allClientJobData();
    // eslint-disable-next-line
  }, []);

  //   Select Job CLient
  const options = jobData.map((item) => ({
    value: item.id,
    label: `${item.companyName} - ${item.clientName} `,
  }));

  const selectedOption = options.find((option) => option.value === clientId);

  // Brand of the chosen client, as set on their jobs
  const clientBrand =
    jobData.find((item) => item.id === clientId)?.partner || "";

  // Choosing a client selects the company that matches their Brand
  useEffect(() => {
    const brandCompany = brandToCompany(clientBrand);
    if (!brandCompany) return;

    const subRole = brandCompany === "Outsource" ? "OutSource" : "Affotax";
    if (auth?.user?.role?.name === "Admin" || access.includes(subRole)) {
      setCompany(brandCompany);
    }
  }, [clientId, clientBrand, auth, access]);

  const handleChange = (selectedOption) => {
    if (selectedOption) {
      setClientId(selectedOption.value);
    } else {
      setClientId("");
    }
  };

  const customStyles = {
    control: (provided) => ({
      ...provided,
      border: "none",
      boxShadow: "none",
      width: "100%",
    }),
    menu: (provided) => ({
      ...provided,
      border: "1px solid #ccc",
    }),
    menuList: (provided) => ({
      ...provided,
      padding: 0,
    }),
    option: (provided, state) => ({
      ...provided,
      backgroundColor: state.isSelected
        ? "#f0f0f0" // selected
        : state.isFocused
        ? "#e6f0ff" // hover/focus
        : "white",
      color: "black",
      cursor: "pointer",
    }),
  };
  // --------------Get All Templates---------->
  const getAllTemplates = async () => {
    try {
      const { data } = await axios.get(
        `${process.env.REACT_APP_API_URL}/api/v1/templates/get/all/template`
      );
      setTemplates(data?.templates);
    } catch (error) {
      console.log(error);
    }
  };

  useEffect(() => {
    getAllTemplates();
    // eslint-disable-next-line
  }, []);

  const templateOptions = templates.map((item) => ({
    value: item._id,
    label: `${item.name} - ${item.description} `,
    description: item.template,
  }));

  const selectedTemplateOption = templateOptions.find(
    (option) => option.value === clientId
  );

  const handleTemplateChange = (selectedOption) => {
    if (selectedOption) {
      setMessage(selectedOption.description);
    } else {
      setClientId("");
    }
  };

  //   -----------------Send Email------------>
  const handleSelectedFile = (e) => {
    const selectedFile = Array.from(e.target.files);
    setFiles([...files, ...selectedFile]);
  };

  const removeSelectFile = (name) => {
    const filterFiles = Array.from(files).filter((item) => item.name !== name);
    setFiles(filterFiles);
  };

  const sendEmail = async (e) => {
    e.preventDefault();
    if (!company) {
      toast.error("Company is required!");
      return;
    }
    setLoading(true);
    try {
      const emailData = new FormData();
      emailData.append("company", company);
      emailData.append("clientId", clientId);
      emailData.append("subject", subject);
      emailData.append("message", message);
      emailData.append("email", email);
      emailData.append("jobHolder", jobHolder);

      if (clientEmail) {
        emailData.append("clientName", clientName);
        emailData.append("companyName", companyName);
      }

      if (company === "Affotax" && trustPilotBcc) {
        emailData.append("trustPilotBcc", "true");
      }

      files.forEach((file) => {
        emailData.append("files", file);
      });

 

      const { data } = await axios.post(
        `${process.env.REACT_APP_API_URL}/api/v1/tickets/send/email`,
        emailData
      );
      if (data) {
        // getEmails();
        toast.success("Email send successfully!");
        setLoading(false);
        setShowSendModal(false);
        setCompany("");
        setFiles([]);
        setMessage("");
        setClientId("");
        setSubject("");
        setTemplates("");
        setEmail("");
        setType("client");
      }
    } catch (error) {
      console.log(error);
      setLoading(false);
      toast.error(error?.response?.data?.message || "Error while send email!");
    }
  };






  return (
    <div className="w-full h-[100%] flex items-center justify-center py-3 px-4 overflow-y-auto rounded-md bg-black/30 backdrop-blur-sm ">
      <div className="w-[55rem] rounded-md  border flex flex-col gap-4 bg-white mt-[5rem] 3xl:mt-0 relative">
        <div className="flex items-center justify-between px-4 pt-2">
          <h1 className="text-[20px] font-semibold text-black">
            Create New Ticket
          </h1>

          <div className="flex items-center gap-6">
            {isFetching && (
              <div className="flex flex-row items-center gap-2  animate-pulse">
                {" "}
                <TbLoader2 className="h-6 w-6 text-orange-500 animate-spin" />{" "}
                <span className="text-gray-800 text-base font-medium">
                  Loading client info...
                </span>{" "}
              </div>
            )}
            <span
              className=" cursor-pointer"
              onClick={() => {
                setShowSendModal(false);
              }}
            >
              <IoClose className="h-6 w-6 " />
            </span>
          </div>
        </div>
        <hr className="h-[1px] w-full bg-gray-400 " />
        <form
          className="flex flex-col gap-4 w-full pb-4 px-4 "
          onSubmit={sendEmail}
        >
          <select
            className={`${style.input}`}
            value={company}
            required
            onChange={(e) => setCompany(e.target.value)}
          >
            <option>Select Company</option>
            {(auth?.user?.role?.name === "Admin" ||
              access.includes("Affotax")) && (
              <option value="Affotax">Affotax-info@affotax.com</option>
            )}
            {(auth?.user?.role?.name === "Admin" ||
              access.includes("OutSource")) && (
              <option value="Outsource">
                Outsource-admin@outsourceaccountings.co.uk
              </option>
            )}
          </select>
          {/* Select Type */}
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="type"
                value="client"
                checked={type === "client"}
                onChange={(e) => setType(e.target.value)}
                className="h-4 w-4  text-orange-600 focus:ring-orange-500"
              />
              <span className="text-sm">Client</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="type"
                value="manual"
                checked={type === "manual"}
                onChange={(e) => setType(e.target.value)}
                className="h-4 w-4  text-orange-600 focus:ring-orange-500"
              />
              <span className="text-sm">Manual</span>
            </label>
          </div>

          {/*  */}

          {type === "client" ? (
            <Select
              className={`${style.input} h-[2.6rem] flex items-center justify-center px-0 py-0`}
              value={selectedOption}
              onChange={handleChange}
              options={options}
              placeholder="To"
              styles={customStyles}
              isClearable
            />
          ) : (
            <input
              type="email"
              placeholder="Enter Email..."
              required
              className={`${style.input} w-full`}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          )}
          {/*  */}
          <input
            type="text"
            placeholder="Subject"
            required
            className={`${style.input} w-full`}
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
          />
          {/*  */}
          <Select
            className={`${style.input} w-full h-[2.6rem] flex items-center justify-center px-0 py-0`}
            value={selectedTemplateOption}
            onChange={handleTemplateChange}
            options={sortOptions(templateOptions, inputValue)} // sorted each render
            placeholder="Template"
            components={{ Option: HighlightedOption }}
            filterOption={filterOption} // keep react-select filtering
            isClearable
            styles={customStyles}
            onInputChange={(val) => setInputValue(val)}
          />
          {/*  */}
          <CustomEditor template={message} setTemplate={setMessage} />
          {/*  */}
          <div className="flex items-start">
            <input
              type="file"
              id="file"
              multiple
              accept="image/*, .pdf, .doc, .xls, .xlsx, .ppt, .pptx, .txt, .rtf, .odt, .ods, .csv"
              className="hidden"
              onChange={(e) => handleSelectedFile(e)}
            />
            <label
              htmlFor="file"
              title="Upload File"
              className="w-[3rem] h-[3rem] rounded-md border-2 border-orange-600 cursor-pointer border-dashed flex items-center justify-center flex-col"
            >
              <RiUploadCloud2Fill className="h-6 w-6 text-orange-600" />
              {/* <span>Upload file</span> */}
            </label>
            <div className="flex items-center flex-wrap gap-2 ml-1">
              {files &&
                Array.from(files)?.map((item) => (
                  <div className="w-fit gap-2 py-1 px-1 rounded-sm bg-gray-50 flex items-center">
                    <span className="text-blue-500 font-medium text-[12px]">
                      {item.name}
                    </span>
                    <span
                      onClick={() => removeSelectFile(item.name)}
                      className="cursor-pointer"
                    >
                      <IoClose className="h-4 w-4 " />
                    </span>
                  </div>
                ))}
            </div>
          </div>

            
          {
            (isAdmin(auth.user) || hasSubrole(auth.user, "Tickets", "TrustPilot")) &&

            <div>
            <label
              title="Include Trustpilot BCC (option available only for Affotax)"
              htmlFor="trustPilotBcc"
              className={`text-sm font-medium  flex  items-center justify-start gap-2 mt-2 p-2 rounded-md border max-w-[200px] 
    
                transition-colors duration-200
                  ${
                    company === "Affotax"
                      ? "text-gray-800 cursor-pointer border-orange-300 hover:border-orange-500"
                      : "text-gray-400 cursor-not-allowed opacity-50 border-gray-300"
                  }
                  `}
                        >
                          <input
                            type="checkbox"
                            id="trustPilotBcc"
                            checked={trustPilotBcc}
                            disabled={company !== "Affotax"}
                            onChange={(e) => setTrustPilotBcc(e.target.checked)}
                            className={`appearance-none h-4 w-4 border border-gray-400 rounded
                    checked:bg-orange-600 checked:border-orange-600
                    checked:before:content-['✓']
                    checked:before:text-white checked:before:block
                    checked:before:text-center checked:before:leading-4
                    accent-orange-500 
                  
                `}
              />
              Include Trustpilot BCC
            </label>
          </div>
          }



          <div
            className={`w-full flex items-center ${
              auth?.user?.role?.name === "Admin"
                ? "justify-between"
                : "justify-end"
            } gap-8`}
          >
            {auth?.user?.role?.name === "Admin" && (
              <select
                value={jobHolder}
                className="w-[160px] h-[2rem] rounded-md border border-gray-400 outline-none text-[15px] px-2 py-1 bg-gray-50"
                onChange={(e) => {
                  setJobHolder(e.target.value);
                }}
              >
                <option value="">Select Jobholder</option>
                {users?.map((jobHold, i) => (
                  <option value={jobHold?.name} key={i}>
                    {jobHold.name}
                  </option>
                ))}
              </select>
            )}

            <button
              disabled={loading}
              className={`${style.button1} text-[15px] `}
              type="submit"
              style={{ padding: ".4rem 1rem" }}
            >
              {loading ? (
                <TbLoader2 className="h-5 w-5 animate-spin text-white" />
              ) : (
                <span>Send</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
