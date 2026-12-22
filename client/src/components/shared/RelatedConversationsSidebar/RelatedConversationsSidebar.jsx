import axios from "axios";
import React, { useEffect, useState } from "react";
import {
  Drawer,
  IconButton,
  CircularProgress,
} from "@mui/material";
import {
  IoClose,
  IoMailOutline,
  IoMailOpenOutline,
} from "react-icons/io5";
import { FaWhatsapp } from "react-icons/fa";
import { FiMessageCircle } from "react-icons/fi";
import { MdOutlineCreate } from "react-icons/md";
import { useSelector } from "react-redux";

import Thread from "../../gmail/thread/Thread";
import ChatWindow from "../../whatsapp/chat/ChatWindow/ChatWindow"; // adjust to real path/props
import ComposeWindow from "../../gmail/compose/ComposeWindow";
import ComposeMobile from "../../gmail/compose/ComposeMobile";
import EmailCommentList from "../../gmail/comments/CommentList";
import WhatsappCommentList from "../../whatsapp/comments/CommentList";
import { useIsMobile } from "../../gmail/hooks/useIsMobile";
import { useGetInboxUsersQuery } from "../../../redux/api/inboxUserApi";

const API_URL = process.env.REACT_APP_API_URL;
const MAILBOX_URL = `${API_URL}/api/v1/gmail/get-mailbox`;
const CHATS_URL = `${API_URL}/api/v1/whatsapp/conversations`; // swap for your real endpoint

// Mailboxes the server can send from (see getGmailClient on the server)
const MAILBOXES = ["affotax", "outsource"];

/**
 * type: "ticket" | "lead"
 * id: the ticket/lead _id
 */
const RelatedConversationsSidebar = ({
  open,
  onClose,
  type = "ticket",
  id,
  companyName,
}) => {
  const [emailThreads, setEmailThreads] = useState([]);
  const [whatsappChats, setWhatsappChats] = useState([]);
  const [selected, setSelected] = useState(null); // { channel: "email"|"whatsapp", data }
  const [loading, setLoading] = useState(false);
  const [isComposeOpen, setIsComposeOpen] = useState(false);
  // Comments column: open by default where it fits beside the conversation
  // (Tailwind xl); on smaller screens it starts hidden and opens as an overlay.
  const [showComments, setShowComments] = useState(
    () => typeof window === "undefined" || window.innerWidth >= 1280,
  );

  const {
    auth: { user },
  } = useSelector((state) => state.auth);

  const isMobile = useIsMobile();
  const Compose = isMobile ? ComposeMobile : ComposeWindow;

  const filterKey = type === "lead" ? "leadId" : "ticketId";
  const canCompose = Boolean(id) && MAILBOXES.includes(companyName);

    
    const {
    data: inboxUsers = [],
    isLoading: usersLoading,
    isFetching: usersFetching,
    error: usersError,
  } = useGetInboxUsersQuery();
  
  
console.log("THE CHATS ARE ", whatsappChats)

  // selectThreadId: Gmail thread id to select once loaded (a just-sent email)
  const fetchAll = async (selectThreadId) => {
    if (!id) return;
    setLoading(true);

    try {
      const [emailRes, chatRes] = await Promise.all([
        axios.get(MAILBOX_URL, {
          params: { [filterKey]: id, ...(companyName ? { companyName } : {}) },
        }),
        axios.get(CHATS_URL, {
          params: { [filterKey]: id, ...(companyName ? { companyName } : {}) },
        }).catch((err) => {
          console.error("Failed to fetch WhatsApp chats:", err);
          return { data: { chats: [] } };
        }),
      ]);

      const threads = emailRes?.data?.threads || [];
      const chats = chatRes?.data?.conversations || [];

      setEmailThreads(threads);
      setWhatsappChats(chats);

      setSelected((prev) => {
        const composed =
          selectThreadId && threads.find((t) => t.threadId === selectThreadId);
        if (composed) return { channel: "email", data: composed };

        if (prev) {
          const stillThere =
            prev.channel === "email"
              ? threads.find((t) => t._id === prev.data._id)
              : chats.find((c) => c._id === prev.data._id);
          if (stillThere) return { channel: prev.channel, data: stillThere };
        }
        if (threads[0]) return { channel: "email", data: threads[0] };
        if (chats[0]) return { channel: "whatsapp", data: chats[0] };
        return null;
      });
    } catch (error) {
      console.error("Failed to fetch related conversations:", error);
      setEmailThreads([]);
      setWhatsappChats([]);
      setSelected(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open && id) fetchAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, id]);


  // The compose window (and its draft) must not carry over to the next lead / ticket
  useEffect(() => {
    if (!open) setIsComposeOpen(false);
  }, [open]);

  const handleOnClose = (event, reason) => {
    // Escape closes the compose window first, not the whole drawer. The drawer
    // swallows the key event, so the compose window never sees it itself.
    if (reason === "escapeKeyDown" && isComposeOpen) {
      setIsComposeOpen(false);
      return;
    }

    setEmailThreads([]);
      setWhatsappChats([]);
      setSelected(null);

    onClose();
  }
 

  const totalCount = emailThreads.length + whatsappChats.length;

  const entityLabel = type === "lead" ? "lead" : "ticket";
  const selectedTitle = !selected
    ? ""
    : selected.channel === "email"
      ? selected.data.subject || "(No subject)"
      : selected.data.profileName || selected.data.phone || "(Unknown contact)";
  const commentsOpen = showComments && Boolean(selected);

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={handleOnClose}
      PaperProps={{
        sx: { width: { xs: "100%", sm: "90%", md: "80%", lg: "75%", xl: "70%" }, maxWidth: "1500px" },
      }}
    >
      <div className="h-full flex flex-col bg-gray-100">
        {/* Header */}
        <div className="h-[58px] shrink-0 bg-white border-b px-5 flex items-center justify-between">
          <div className="min-w-0 flex items-center gap-2">
            <IoMailOutline className="text-orange-500 text-xl" />
            <h2 className="font-semibold text-gray-800 truncate">
              {type === "lead" ? "Lead" : "Ticket"} Conversations
            </h2>
            {totalCount > 0 && (
              <span className="text-xs px-2 py-0.5 rounded-full bg-orange-100 text-orange-600">
                {totalCount}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowComments((prev) => !prev)}
              disabled={!selected}
              aria-pressed={commentsOpen}
              title={
                !selected
                  ? "Select a conversation to see its comments"
                  : showComments
                    ? "Hide comments"
                    : "Show comments"
              }
              className={`
                flex items-center gap-2 h-9 px-4
                text-sm font-medium rounded-2xl border
                transition-all duration-200 ease-in-out
                disabled:opacity-50 disabled:cursor-not-allowed
                ${
                  commentsOpen
                    ? "bg-orange-50 border-orange-200 text-orange-600 hover:bg-orange-100"
                    : "bg-white border-gray-300 text-gray-600 hover:bg-gray-50 disabled:hover:bg-white"
                }
              `}
            >
              <FiMessageCircle className="text-base flex-shrink-0" />
              <span className="hidden sm:inline font-google tracking-wide">
                Comments
              </span>
            </button>

            <button
              type="button"
              onClick={() => setIsComposeOpen(true)}
              disabled={!canCompose}
              title={
                canCompose
                  ? `New email, linked to this ${entityLabel}`
                  : type === "lead"
                    ? "Set the lead's brand to Affotax or Outsource to send an email"
                    : "This ticket has no company mailbox to send from"
              }
              className="
                flex items-center gap-2 h-9 px-4
                bg-[#C2E7FF] hover:bg-[#B3D7EF] text-[#001D35]
                text-sm font-medium rounded-2xl
                shadow-sm hover:shadow-md
                transition-all duration-200 ease-in-out
                disabled:opacity-50 disabled:cursor-not-allowed
                disabled:hover:bg-[#C2E7FF] disabled:hover:shadow-sm
              "
            >
              <MdOutlineCreate className="text-lg flex-shrink-0" />
              <span className="hidden sm:inline font-google tracking-wide">
                Compose
              </span>
            </button>

            <IconButton onClick={onClose}>
              <IoClose />
            </IconButton>
          </div>
        </div>

        {/* Body */}
        <div className="relative flex-1 min-h-0 flex">
          {/* Combined list */}
          <div className="mini-scrollbar w-[280px] shrink-0 bg-white border-r flex flex-col overflow-y-auto">
            {loading ? (
              <div className="h-full flex items-center justify-center">
                <CircularProgress size={25} />
              </div>
            ) : (
              <>
                {/* Emails */}
                <div className="px-4 py-3 border-b">
                  <div className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                    Emails
                  </div>
                  <div className="text-xs text-gray-400 mt-1">
                    {emailThreads.length} email{emailThreads.length !== 1 ? "s" : ""}
                  </div>
                </div>

                {emailThreads.length === 0 ? (
                  <div className="px-4 py-4 text-xs text-gray-400">No linked emails.</div>
                ) : (
                  emailThreads.map((thread) => {
                    console.log(" THE THREAD IS ", thread)
                    const isSelected = selected?.channel === "email" && selected.data._id === thread._id;
                    const isUnread = Number(thread.unreadComments || 0) > 0 || thread.status === "Unread";

                    return (
                      <button
                        key={thread._id}
                        type="button"
                        onClick={() => setSelected({ channel: "email", data: thread })}
                        className={`w-full text-left px-4 py-3 border-b transition-colors ${
                          isSelected
                            ? "bg-orange-50 border-l-4 border-l-orange-500"
                            : "hover:bg-gray-50 border-l-4 border-l-transparent"
                        }`}
                      >
                        <div className="flex items-start gap-2">
                          <div className="pt-0.5">
                            {isUnread ? (
                              <IoMailOutline className="text-orange-500" />
                            ) : (
                              <IoMailOpenOutline className="text-gray-400" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className={`text-sm truncate ${isUnread ? "font-semibold text-gray-800" : "font-medium text-gray-700"}`}>
                              {thread.subject || "(No subject)"}
                            </div>
                            <div className="flex items-center gap-2 mt-1">
                              {thread.companyName && (
                                <span className="text-[10px] text-gray-400">{thread.companyName}</span>
                              )}
                              {isUnread && <span className="w-1.5 h-1.5 rounded-full bg-orange-500" />}
                            </div>
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}

                {/* WhatsApp — same structure, below the email list */}
                <div className="px-4 py-3 border-b border-t mt-2">
                  <div className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                    WhatsApp
                  </div>
                  <div className="text-xs text-gray-400 mt-1">
                    {whatsappChats.length} chat{whatsappChats.length !== 1 ? "s" : ""}
                  </div>
                </div>

                {whatsappChats.length === 0 ? (
                  <div className="px-4 py-4 text-xs text-gray-400">No linked WhatsApp chats.</div>
                ) : (
                  whatsappChats.map((chat) => {
                    const isSelected = selected?.channel === "whatsapp" && selected.data._id === chat._id;
                    const isUnread = Number(chat.unreadCount || 0) > 0;

                    return (
                      <button
                        key={chat._id}
                        type="button"
                        onClick={() => setSelected({ channel: "whatsapp", data: chat })}
                        className={`w-full text-left px-4 py-3 border-b transition-colors ${
                          isSelected
                            ? "bg-green-50 border-l-4 border-l-green-500"
                            : "hover:bg-gray-50 border-l-4 border-l-transparent"
                        }`}
                      >
                        <div className="flex items-start gap-2">
                          <div className="pt-0.5">
                            <FaWhatsapp className={isUnread ? "text-green-500" : "text-gray-400"} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className={`text-sm truncate ${isUnread ? "font-semibold text-gray-800" : "font-medium text-gray-700"}`}>
                              {chat.profileName || chat.phone || "(Unknown contact)"}
                            </div>
                            <div className="flex items-center gap-2 mt-1">
                              {chat.lastMessage && (
                                <span className="text-[10px] text-gray-400 truncate">
                                  {chat.lastMessage}
                                </span>
                              )}
                              {isUnread && <span className="w-1.5 h-1.5 rounded-full bg-green-500" />}
                            </div>
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </>
            )}
          </div>

          {/* Detail pane */}
          <div className="flex-1 min-w-0 min-h-0 p-0">
            {!selected ? (
              <div className="h-full flex items-center justify-center text-sm text-gray-400">
                Select a conversation
              </div>
            ) : selected.channel === "email" ? (
              <div className="h-full bg-white rounded-lg border shadow-sm overflow-hidden">
                <Thread
                   key={`${selected.data.companyName || ""}-${selected.data.threadId || selected.data._id}`}
                  variant="compact"
                  companyName={selected.data.companyName}
                  threadId={selected.data.threadId}


                  users={inboxUsers}


                   
                   
                />
              </div>
            ) : (
              <div className="h-full bg-white rounded-lg border shadow-sm overflow-hidden">
                 
                <ChatWindow
                  key={selected.data._id}
                   chat={selected.data}
                  users={inboxUsers}
                />
              </div>
            )}
          </div>

          {/* Comments of the selected conversation: a column beside the
              conversation on wide screens, an overlay on top of it below xl.
              z-[45] keeps the overlay above the conversation's own sticky
              bars (up to z-40) and below its dialogs and the compose window. */}
          {commentsOpen && (
            <div
              className="
                mini-scrollbar w-[340px] max-w-full shrink-0
                bg-white border-l flex flex-col min-h-0
                absolute inset-y-0 right-0 z-[45] shadow-xl
                xl:static xl:z-auto xl:shadow-none
              "
            >
              <div className="px-4 py-3 border-b shrink-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500">
                  <FiMessageCircle />
                  Comments
                </div>
                <div className="flex items-center gap-1.5 text-xs text-gray-400 mt-1 min-w-0">
                  {selected.channel === "email" ? (
                    <IoMailOutline className="shrink-0 text-orange-500" />
                  ) : (
                    <FaWhatsapp className="shrink-0 text-green-500" />
                  )}
                  <span className="truncate" title={selectedTitle}>
                    {selectedTitle}
                  </span>
                </div>
              </div>

              <div className="flex-1 min-h-0">
                {selected.channel === "email" ? (
                  <EmailCommentList
                    key={`email-${selected.data._id}`}
                    embedded
                    threadId={selected.data._id}
                    currentUserId={user?.id}
                    users={inboxUsers}
                  />
                ) : (
                  <WhatsappCommentList
                    key={`whatsapp-${selected.data._id}`}
                    embedded
                    conversationId={selected.data._id}
                    currentUserId={user?.id}
                    users={inboxUsers}
                  />
                )}
              </div>
            </div>
          )}
        </div>

        {/* Rendered inside the drawer so the drawer's focus trap allows typing */}
        {canCompose && (
          <Compose
            open={isComposeOpen}
            onClose={() => setIsComposeOpen(false)}
            companyName={companyName}
            leadId={type === "lead" ? id : undefined}
            ticketId={type === "lead" ? undefined : id}
            onSent={(res) => fetchAll(res?.data?.threadId)}
          />
        )}
      </div>
    </Drawer>
  );
};

export default RelatedConversationsSidebar;