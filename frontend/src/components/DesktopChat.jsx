import { useEffect, useRef, useState } from "react";
import { enablePushNotifications } from "../utils/pushNotifications";
import EmojiPicker from "emoji-picker-react";
function DesktopChat({ chat }) {
  const {
    navigate,
    myProfile,
    groups,
    createGroup,
    updateGroup,
    requestCount,
    selectedFriend,
    setSelectedFriend,
    selectedGroup,
    setSelectedGroup,
    openGroup,
    groupMessages,
    groupMessage,
    setGroupMessage,
    groupLoading,
    sendGroupMessage,
    groupSelectedFile,
    setGroupSelectedFile,
    groupUploading,
    groupMediaUrls,
    sendGroupMedia,
    search,
    setSearch,
    messages,
    mediaUrls,
    messageStatuses,
    newMessage,
    isWhisper,
    setIsWhisper,
    loading,
    chatError,
    friendTyping,
    onlineUsers,
    messagesContainerRef,
    getPhoto,
    filteredConnections,
    handleTyping,
    sendMessage,
    deleteMessage,
    forwardMessage,
    deleteOrLeaveGroup,
    selectedFile,
    setSelectedFile,
    uploading,
    handleFileSelect,
    sendMedia,
  } = chat;

  const [sidebarWidth, setSidebarWidth] = useState(30);
  const [activeDeleteMenu, setActiveDeleteMenu] = useState(null);
  const [selectedMessages, setSelectedMessages] = useState([]);
  const [showMessageSearch, setShowMessageSearch] = useState(false);
const [messageSearch, setMessageSearch] = useState("");
  const [forwardingMessage, setForwardingMessage] = useState(null);
  const [forwardingSelectedMessages, setForwardingSelectedMessages] = useState(false);
  const [forwardingLoading, setForwardingLoading] = useState(false);
  const [forwardReceiver, setForwardReceiver] = useState(null);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [previewMedia, setPreviewMedia] = useState(null);
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [showGroupInfo, setShowGroupInfo] = useState(false);
  const [showEditGroup, setShowEditGroup] = useState(false);
  const [editGroupName, setEditGroupName] = useState("");
  const [editGroupDescription, setEditGroupDescription] = useState("");
  const [editGroupPicture, setEditGroupPicture] = useState(null);
  const [editGroupPicturePreview, setEditGroupPicturePreview] = useState("");
  const [groupUpdating, setGroupUpdating] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [selectedMembers, setSelectedMembers] = useState([]);
  const [groupPicture, setGroupPicture] = useState(null);
  const [groupPicturePreview, setGroupPicturePreview] = useState("");
  const chatContainerRef = useRef(null);

  const displayedMessages = selectedGroup ? groupMessages : messages;
  const filteredMessages = displayedMessages.filter((message) => {
  if (!messageSearch.trim()) return true;

  return message.text
    ?.toLowerCase()
    .includes(messageSearch.toLowerCase());
});
  const currentFile = selectedGroup ? groupSelectedFile : selectedFile;
  const currentUploading = selectedGroup ? groupUploading : uploading;
  const isGroupAdmin =
    (selectedGroup?.admin?._id || selectedGroup?.admin)?.toString() ===
    myProfile?._id?.toString();
  const handleAttachmentChange = (e) => {
    const file = e.target.files?.[0] || null;

    if (selectedGroup) {
      setGroupSelectedFile(file);
    } else {
      handleFileSelect({ target: { files: file ? [file] : [] } });
    }

    e.target.value = "";
  };
  const handleGroupPictureChange = (e) => {
    const file = e.target.files?.[0];

    if (!file) return;

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      alert("Please select a JPG, PNG or WEBP image.");
      e.target.value = "";
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      alert("Group picture must not exceed 5 MB.");
      e.target.value = "";
      return;
    }

    if (groupPicturePreview) {
      URL.revokeObjectURL(groupPicturePreview);
    }

    setGroupPicture(file);
    if (groupPicturePreview) {
      URL.revokeObjectURL(groupPicturePreview);
    }

    setGroupPicturePreview(URL.createObjectURL(file));
    e.target.value = "";
  };
  const handleMediaSend = () => {
    if (selectedGroup) {
      sendGroupMedia();
    } else {
      sendMedia();
    }
  };

  const handleMediaCancel = () => {
    if (selectedGroup) {
      setGroupSelectedFile(null);
    } else {
      setSelectedFile(null);
    }
  };

  const enableNotifications = async () => {
    try {
      await enablePushNotifications();
      alert("Push notifications enabled successfully!");
    } catch (error) {
      alert(error.message);
    }
  };
  const handleForwardMessage = async () => {
  if (!forwardReceiver) return;

  setForwardingLoading(true);

  let success = true;

  if (forwardingSelectedMessages) {
    for (const messageId of selectedMessages) {
      const result = await forwardMessage(messageId, forwardReceiver._id);

      if (!result) {
        success = false;
        break;
      }
    }
  } else if (forwardingMessage) {
    success = await forwardMessage(
      forwardingMessage._id,
      forwardReceiver._id,
    );
  }

  setForwardingLoading(false);

  if (success) {
    setForwardingMessage(null);
    setForwardingSelectedMessages(false);
    setForwardReceiver(null);
    setSelectedMessages([]);
    setActiveDeleteMenu(null);

    alert("Message(s) forwarded successfully!");
  } else {
    alert("Some messages could not be forwarded.");
  }
};
  const toggleMessageSelection = (messageId) => {
  setSelectedMessages((previous) =>
    previous.includes(messageId)
      ? previous.filter((id) => id !== messageId)
      : [...previous, messageId],
  );
};
 const handleEmojiClick = (emojiData) => {
  if (selectedGroup) {
    setGroupMessage((previous) => previous + emojiData.emoji);
  } else {
    chat.setNewMessage((previous) => previous + emojiData.emoji);
  }

  setShowEmojiPicker(false);
};
  useEffect(() => {
    const handlePointerMove = (e) => {
      if (!isDragging || !chatContainerRef.current) return;

      const container = chatContainerRef.current;
      const containerRect = container.getBoundingClientRect();

      const newWidth =
        ((e.clientX - containerRect.left) / containerRect.width) * 100;

      if (newWidth >= 20 && newWidth <= 50) {
        setSidebarWidth(newWidth);
      }
    };

    const handlePointerUp = () => {
      setIsDragging(false);
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);

    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
    };
  }, [isDragging]);

  return (
    <div className="flex h-screen overflow-hidden bg-[#111B21] text-[#E9EDEF]">
      <aside className="flex w-[85px] shrink-0 flex-col items-center border-r border-[#2A3942] bg-[#172229] px-2 py-5">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#00A884] text-2xl font-bold text-white shadow-lg">
          W
        </div>

        <div className="mt-10 flex w-full flex-col items-center gap-3">
          <button
            onClick={() => {
              setSelectedFriend(null);
              setSelectedGroup(null);
            }}
            title="Chats"
            className="flex w-full flex-col items-center gap-2 rounded-xl bg-[#075E54]/30 py-3 text-[#00A884] transition-colors hover:bg-[#075E54]/50"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="23"
              height="23"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z" />
            </svg>
            <span className="text-[11px] font-semibold">Chats</span>
          </button>

          <button
            onClick={() => navigate("/find-people")}
            title="Explore"
            className="flex w-full flex-col items-center gap-2 rounded-xl py-3 text-[#8696A0] transition-colors hover:bg-[#2A3942] hover:text-white"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="23"
              height="23"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.35-4.35" />
              <path d="M11 8v6M8 11h6" />
            </svg>
            <span className="text-[11px] font-medium">Explore</span>
          </button>

          <button
            onClick={() => navigate("/connection-requests")}
            title="Requests"
            className="relative flex w-full flex-col items-center gap-2 rounded-xl py-3 text-[#8696A0] transition-colors hover:bg-[#2A3942] hover:text-white"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="23"
              height="23"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
              <circle cx="10" cy="7" r="4" />
              <path d="M20 8v6M23 11h-6" />
            </svg>

            <span className="text-[11px] font-medium">Requests</span>

            {requestCount > 0 && (
              <span className="absolute right-1 top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#00A884] px-1 text-[10px] font-bold text-white">
                {requestCount}
              </span>
            )}
          </button>
        </div>

        <div className="mt-auto flex w-full flex-col items-center gap-2">
          <div className="h-px w-10 bg-[#2A3942]"></div>

          <button
            onClick={() => navigate("/my-profile")}
            title="My Profile"
            className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-full border-2 border-[#00A884]/50 bg-[#075E54] font-semibold text-white transition-all hover:border-[#00A884]"
          >
            {myProfile?.profilePicture ? (
              <img
                src={getPhoto(myProfile.profilePicture)}
                alt="Profile"
                className="h-full w-full object-cover"
              />
            ) : (
              myProfile?.username?.charAt(0).toUpperCase() || "U"
            )}
          </button>

          <span className="max-w-full truncate text-[10px] text-[#8696A0]">
            {myProfile?.username || "Profile"}
          </span>
        </div>
      </aside>

      <div
        ref={chatContainerRef}
        className={`flex min-w-0 flex-1 overflow-hidden ${
          isDragging ? "select-none cursor-col-resize" : ""
        }`}
      >
        <section
          className="relative flex shrink-0 flex-col overflow-hidden border-r border-[#2A3942] bg-[#202C33]"
          style={{ width: `${sidebarWidth}%` }}
        >
          <header className="flex h-[72px] shrink-0 items-center px-5">
            <h1 className="text-2xl font-semibold">Chats</h1>
          </header>

          <div className="shrink-0 px-4 pb-3">
            <input
              type="text"
              placeholder="Search friends and groups..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-full bg-[#2A3942] px-4 py-3 text-sm outline-none"
            />
          </div>
          <div className="px-4 pb-3">
            <button
              onClick={enableNotifications}
              className="w-full rounded-lg bg-[#075E54] px-4 py-2 text-sm text-white hover:bg-[#008F72]"
            >
              Enable Notifications
            </button>
          </div>

          <div className="flex-1 overflow-y-auto [&::-webkit-scrollbar]:w-[5px] [&::-webkit-scrollbar-track]:bg-[#202C33] [&::-webkit-scrollbar-thumb]:bg-[#2A3942] [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb:hover]:bg-[#00A884] [scrollbar-width:thin] [scrollbar-color:#2A3942_#202C33]">
            {loading ? (
              <p className="p-6 text-center text-sm text-[#8696A0]">
                Loading chats...
              </p>
            ) : (
              <>
                {groups
                  .filter((group) =>
                    group.name.toLowerCase().includes(search.toLowerCase()),
                  )
                  .map((group) => (
                    <button
                      key={group._id}
                      type="button"
                      onClick={() => openGroup(group)}
                      className={`flex w-full items-center gap-3 border-b border-[#2A3942] px-4 py-4 text-left hover:bg-[#2A3942] ${
                        selectedGroup?._id === group._id ? "bg-[#2A3942]" : ""
                      }`}
                    >
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#075E54] text-xl text-white">
                        {group.groupPictureUrl ? (
                          <img
                            src={group.groupPictureUrl}
                            alt={group.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <svg>...</svg>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <h3 className="truncate font-medium">{group.name}</h3>
                        <p className="mt-1 text-xs text-[#8696A0]">
                          {group.members?.length || 0} members
                        </p>
                      </div>
                    </button>
                  ))}

                {filteredConnections
                  .filter((item) => {
                    const friend = item.user;
                    const searchText = search.toLowerCase();

                    return (
                      friend.name?.toLowerCase().includes(searchText) ||
                      friend.username?.toLowerCase().includes(searchText)
                    );
                  })
                  .map((item) => {
                    const friend = item.user;

                    return (
                      <button
                        key={item.requestId}
                        onClick={() => {
                          setSelectedGroup(null);
                          setSelectedFriend(friend);
                        }}
                        className={`flex w-full items-center gap-3 border-b border-[#2A3942] px-4 py-4 text-left hover:bg-[#2A3942] ${
                          selectedFriend?._id === friend._id
                            ? "bg-[#2A3942]"
                            : ""
                        }`}
                      >
                        <div
                          className={`relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 ${
                            onlineUsers.includes(friend._id)
                              ? "border-[#00A884]"
                              : "border-[#8696A0]"
                          } bg-[#075E54] font-semibold`}
                        >
                          {friend.profilePicture ? (
                            <img
                              src={getPhoto(friend.profilePicture)}
                              alt={friend.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            friend.username?.charAt(0).toUpperCase() ||
                            friend.name?.charAt(0).toUpperCase() ||
                            "U"
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <h3 className="truncate font-medium">
                            {friend.name}
                          </h3>

                          <p className="mt-1 truncate text-xs text-[#8696A0]">
                            @{friend.username || "user"}
                          </p>
                        </div>

                        <span className="hidden text-xs text-[#00A884] lg:inline">
                          Connected
                        </span>
                      </button>
                    );
                  })}

                {filteredConnections.length === 0 && groups.length === 0 && (
                  <div className="px-6 py-12 text-center">
                    <h3 className="font-semibold">No chats yet</h3>

                    <p className="mt-2 text-sm text-[#8696A0]">
                      Find people and connect with them.
                    </p>

                    <button
                      onClick={() => navigate("/find-people")}
                      className="mt-5 rounded-lg bg-[#00A884] px-5 py-2 text-sm font-semibold text-white"
                    >
                      Find People
                    </button>
                  </div>
                )}
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowGroupModal(true)}
            title="Create Group"
            className="absolute bottom-6 right-6 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-[#00A884] text-3xl text-white shadow-xl transition hover:bg-[#008F72]"
          >
            +
          </button>
        </section>

        <div
          onPointerDown={() => setIsDragging(true)}
          className="group relative z-10 w-1 shrink-0 cursor-col-resize bg-[#2A3942] hover:bg-[#00A884]"
          style={{ touchAction: "none" }}
          title="Drag to resize"
        >
          <div className="absolute inset-y-0 -left-1 -right-1"></div>
        </div>

        <main className="flex min-w-0 flex-1 flex-col overflow-hidden bg-[#111B21]">
          {selectedFriend || selectedGroup ? (
            <>
              <header
                onClick={() => {
                  if (selectedGroup) setShowGroupInfo(true);
                }}
                className={`flex h-[72px] shrink-0 items-center gap-3 border-b border-[#2A3942] bg-[#202C33] px-6 ${
                  selectedGroup ? "cursor-pointer hover:bg-[#26343D]" : ""
                }`}
              >
                {" "}
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 ${
                    selectedGroup
                      ? "border-[#00A884] bg-[#075E54]"
                      : onlineUsers.includes(selectedFriend?._id)
                        ? "border-[#00A884] bg-[#075E54]"
                        : "border-[#8696A0] bg-[#075E54]"
                  }`}
                >
                  {selectedGroup ? (
                    selectedGroup.groupPictureUrl ? (
                      <img
                        src={selectedGroup.groupPictureUrl}
                        alt={selectedGroup.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <svg
                        width="24"
                        height="24"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                        <circle cx="10" cy="7" r="4" />
                        <path d="M20 8a4 4 0 0 1 0 8" />
                        <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                      </svg>
                    )
                  ) : selectedFriend?.profilePicture ? (
                    <img
                      src={getPhoto(selectedFriend.profilePicture)}
                      alt={selectedFriend.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    selectedFriend?.username?.charAt(0).toUpperCase() ||
                    selectedFriend?.name?.charAt(0).toUpperCase()
                  )}
                </div>
                <div className="min-w-0">
                  <h2 className="truncate font-semibold">
                    {selectedGroup ? selectedGroup.name : selectedFriend.name}
                  </h2>

                  <p
                    className={`text-xs ${
                      selectedGroup || onlineUsers.includes(selectedFriend?._id)
                        ? "text-[#00A884]"
                        : "text-[#8696A0]"
                    }`}
                  >
                    {selectedGroup
                      ? `${selectedGroup.members?.length || 0} members`
                      : onlineUsers.includes(selectedFriend?._id)
                        ? "Online"
                        : "Offline"}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowMessageSearch((prev) => !prev);
                    setMessageSearch("");
                  }}
                  className="ml-auto rounded-full p-2 text-[#AEBAC1] transition hover:bg-[#2A3942] hover:text-white"
                  title="Search messages"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="21"
                    height="21"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <circle cx="11" cy="11" r="8" />
                    <path d="m21 21-4.35-4.35" />
                  </svg>
                </button>
              </header>
{showMessageSearch && (
  <div className="flex items-center gap-3 border-b border-[#2A3942] bg-[#202C33] px-6 py-3">
    <input
      type="text"
      value={messageSearch}
      onChange={(e) => setMessageSearch(e.target.value)}
      placeholder="Search messages..."
      autoFocus
      className="w-full rounded-lg bg-[#2A3942] px-4 py-2 text-sm text-white outline-none placeholder:text-[#8696A0] focus:ring-1 focus:ring-[#00A884]"
    />

    <button
      type="button"
      onClick={() => {
        setShowMessageSearch(false);
        setMessageSearch("");
      }}
      className="text-sm text-[#AEBAC1] hover:text-white"
    >
      Close
    </button>
  </div>
)}
              <div
                ref={messagesContainerRef}
                className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-6 [&::-webkit-scrollbar]:w-[5px] [&::-webkit-scrollbar-track]:bg-[#111B21] [&::-webkit-scrollbar-thumb]:bg-[#2A3942] [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb:hover]:bg-[#00A884] [scrollbar-width:thin] [scrollbar-color:#2A3942_#111B21]"
              >
                {selectedGroup && groupLoading ? (
                  <p className="m-auto text-sm text-[#8696A0]">
                    Loading group messages...
                  </p>
                ) : displayedMessages.length === 0 ? (
                  <div className="m-auto text-center">
                    <h2 className="text-xl font-semibold">
                      Start a conversation
                    </h2>

                    <p className="mt-2 text-sm text-[#8696A0]">
                      Send your first message to{" "}
                      {selectedGroup ? selectedGroup.name : selectedFriend.name}
                      .
                    </p>
                  </div>
                ) : (
                  <>
 
{selectedMessages.length > 0 && (
<div className="sticky top-0 z-50 mb-3 flex items-center justify-between rounded-lg bg-[#202C33] px-4 py-3 shadow-lg">    <span className="text-sm text-white">
      {selectedMessages.length} message(s) selected
    </span>

    <div className="flex items-center gap-3">
      <button
        type="button"
        onClick={async () => {
          const confirmed = window.confirm(
            `Delete ${selectedMessages.length} selected messages for you?`
          );

          if (!confirmed) return;

          for (const messageId of selectedMessages) {
            await deleteMessage(messageId, "delete_for_me");
          }

          setSelectedMessages([]);
        }}
        className="text-sm text-red-400"
      >
        Delete
      </button>
<button
  type="button"
  onClick={() => {
  setForwardingMessage(null);
  setForwardingSelectedMessages(true);
  setForwardReceiver(null);
}}
  className="rounded-lg bg-[#00A884] px-4 py-2 text-sm font-semibold text-white"
>
  Forward
</button>
      <button
        type="button"
        onClick={() => setSelectedMessages([])}
        className="text-sm text-[#00A884]"
      >
        Cancel
      </button>
    </div>
  </div>
)}
{messageSearch.trim() && filteredMessages.length === 0 && (
  <p className="mt-6 text-center text-sm text-[#8696A0]">
    No messages found.
  </p>
)}
{filteredMessages.map((message) => {
                      const senderId = message.sender?._id || message.sender;
                    const isMine = senderId === myProfile?._id;

                    const status = message.isRead
                      ? "read"
                      : messageStatuses[message._id] || "sent";

                    return (
                     <div
  key={message._id}
  className={`flex items-center gap-2 ${
    isMine ? "justify-end" : "justify-start"
  }`}
>
  {selectedMessages.length > 0 && (
    <input
      type="checkbox"
      checked={selectedMessages.includes(message._id)}
      onChange={() => toggleMessageSelection(message._id)}
      className="h-4 w-4 accent-[#00A884]"
    />
  )}
                        <div
                          className={`max-w-[75%] break-words rounded-xl px-4 py-2 ${
                            isMine ? "bg-[#005C4B]" : "bg-[#202C33]"
                          }`}
                        >
                          {selectedGroup && !isMine && (
                            <p className="mb-1 text-xs font-semibold text-[#00A884]">
                              {message.sender?.username ||
                                message.sender?.name ||
                                "User"}
                            </p>
                          )}

                          {!selectedGroup &&
                            message.mediaType === "image" &&
                            (mediaUrls?.[message._id] ? (
                              <img
                                src={mediaUrls[message._id]}
                                alt="Shared image"
                                className="max-w-full rounded-lg"
                              />
                            ) : (
                              <p>Loading media...</p>
                            ))}

                          {!selectedGroup &&
                            message.mediaType === "video" &&
                            (mediaUrls?.[message._id] ? (
                              <video
                                src={mediaUrls[message._id]}
                                controls
                                className="max-w-full rounded-lg"
                              />
                            ) : (
                              <p>Loading media...</p>
                            ))}

                          {!selectedGroup && message.mediaType === "file" && (
                            <div className="mt-2 flex min-w-[220px] max-w-xs items-center gap-3 rounded-lg bg-[#2A3942] p-3">
                              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#075E54] text-xs font-bold text-white">
                                {message.mediaName
                                  ?.split(".")
                                  .pop()
                                  ?.toUpperCase() || "FILE"}
                              </div>

                              <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-medium">
                                  {message.mediaName || "Shared file"}
                                </p>
                                <p className="mt-1 text-xs text-[#AEBAC1]">
                                  {message.mediaSize
                                    ? `${(message.mediaSize / (1024 * 1024)).toFixed(2)} MB`
                                    : "Document"}
                                </p>

                                {mediaUrls?.[message._id] && (
                                  <a
                                    href={mediaUrls[message._id]}
                                    download={
                                      message.mediaName || "shared-file"
                                    }
                                    target="_blank"
                                    rel="noreferrer"
                                    className="mt-2 inline-block text-xs font-semibold text-[#00A884] hover:underline"
                                  >
                                    Download file
                                  </a>
                                )}
                              </div>
                            </div>
                          )}

                          {selectedGroup &&
                            message.mediaType === "image" &&
                            (groupMediaUrls?.[message._id] ? (
                              <img
                                src={groupMediaUrls[message._id]}
                                alt={message.mediaName || "Group image"}
                                onClick={() =>
                                  setPreviewMedia({
                                    type: "image",
                                    url: groupMediaUrls[message._id],
                                  })
                                }
                                className="mt-2 max-h-64 max-w-xs cursor-pointer rounded-lg object-contain"
                              />
                            ) : (
                              <p className="mt-2 text-sm text-gray-400">
                                Loading media...
                              </p>
                            ))}

                          {selectedGroup &&
                            message.mediaType === "video" &&
                            (groupMediaUrls?.[message._id] ? (
                              <video
                                src={groupMediaUrls[message._id]}
                                controls
                                preload="metadata"
                                onClick={() =>
                                  setPreviewMedia({
                                    type: "video",
                                    url: groupMediaUrls[message._id],
                                  })
                                }
                                className="mt-2 max-h-64 max-w-xs cursor-pointer rounded-lg"
                              />
                            ) : (
                              <p className="mt-2 text-sm text-gray-400">
                                Loading media...
                              </p>
                            ))}

                          {selectedGroup && message.mediaType === "file" && (
                            <div className="mt-2 flex min-w-[220px] max-w-xs items-center gap-3 rounded-lg bg-[#2A3942] p-3">
                              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#075E54] text-xs font-bold text-white">
                                {message.mediaName
                                  ?.split(".")
                                  .pop()
                                  ?.toUpperCase() || "FILE"}
                              </div>

                              <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-medium">
                                  {message.mediaName || "Shared file"}
                                </p>
                                <p className="mt-1 text-xs text-[#AEBAC1]">
                                  {message.mediaSize
                                    ? `${(message.mediaSize / (1024 * 1024)).toFixed(2)} MB`
                                    : "Document"}
                                </p>

                                {groupMediaUrls?.[message._id] && (
                                  <a
                                    href={groupMediaUrls[message._id]}
                                    download={
                                      message.mediaName || "shared-file"
                                    }
                                    target="_blank"
                                    rel="noreferrer"
                                    className="mt-2 inline-block text-xs font-semibold text-[#00A884] hover:underline"
                                  >
                                    Download file
                                  </a>
                                )}
                              </div>
                            </div>
                          )}
                          {!selectedGroup && message.isWhisper && (
                            <div className="mb-2 text-xs font-semibold text-[#8DE2C8]">
                              Whisper
                            </div>
                          )}
                          {message.isDeletedForEveryone ? (
                            <p className="text-sm italic text-[#AEBAC1]">
                              This message was deleted
                            </p>
                          ) : (
                           message.text && (
  <p className="whitespace-pre-wrap text-sm">
    {messageSearch.trim() ? (
      message.text.split(
        new RegExp(`(${messageSearch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "gi")
      ).map((part, index) =>
        part.toLowerCase() === messageSearch.toLowerCase() ? (
          <mark
            key={index}
            className="rounded bg-yellow-400 px-1 text-black"
          >
            {part}
          </mark>
        ) : (
          <span key={index}>{part}</span>
        )
      )
    ) : (
      message.text
    )}
  </p>
)
                          )}
                          {!selectedGroup && !message.isDeletedForEveryone && (
                            <div className="relative mt-2 flex justify-end">
                              <button
                                type="button"
                                onClick={() =>
                                  setActiveDeleteMenu(
                                    activeDeleteMenu === message._id
                                      ? null
                                      : message._id,
                                  )
                                }
                                className="rounded px-2 py-1 text-xs text-[#AEBAC1] hover:bg-[#2A3942]"
                              >
                                ⋮
                              </button>

                              {activeDeleteMenu === message._id && (
                                <div className="absolute right-0 top-8 z-20 w-48 rounded-lg border border-[#3B4A54] bg-[#202C33] p-2 shadow-xl">
                                  {!message.isWhisper && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setForwardingMessage(message);
                                        setForwardReceiver(null);
                                        setActiveDeleteMenu(null);
                                      }}
                                      className="w-full rounded px-3 py-2 text-left text-sm hover:bg-[#2A3942]"
                                    >
                                      Forward
                                    </button>
                                    
                                  )}
                                  <button
  onClick={() => {
    toggleMessageSelection(message._id);
    setActiveDeleteMenu(null);
  }}
  className="w-full px-3 py-2 text-left text-sm hover:bg-[#374045]"
>
  Select
</button>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const confirmed = window.confirm(
                                        "Delete this message only for you?",
                                      );

                                      if (!confirmed) return;

                                      await deleteMessage(
                                        message._id,
                                        "delete_for_me",
                                      );
                                      setActiveDeleteMenu(null);
                                    }}
                                    className="w-full rounded px-3 py-2 text-left text-sm hover:bg-[#2A3942]"
                                  >
                                    Delete for me
                                  </button>

                                  {isMine && (
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        const confirmed = window.confirm(
                                          "Delete this message for everyone?",
                                        );

                                        if (!confirmed) return;

                                        await deleteMessage(
                                          message._id,
                                          "delete_for_everyone",
                                        );
                                        setActiveDeleteMenu(null);
                                      }}
                                      className="w-full rounded px-3 py-2 text-left text-sm text-red-400 hover:bg-[#2A3942]"
                                    >
                                      Delete for everyone
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                          {!selectedGroup && isMine && (
                            <div className="mt-1 flex justify-end">
                              <span
                                className={`text-xs font-semibold ${
                                  status === "read"
                                    ? "text-[#53BDEB]"
                                    : "text-[#AEBAC1]"
                                }`}
                              >
                                {status === "sent" ? "✓" : "✓✓"}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  </>
                )}

                {chatError && (
                  <p className="text-center text-sm text-red-400">
                    {chatError}
                  </p>
                )}

                {!selectedGroup && friendTyping && (
                  <div className="flex animate-in fade-in duration-200 justify-start">
                    <div className="flex items-center gap-2 rounded-2xl rounded-bl-sm border border-[#2A3942] bg-[#202C33] px-4 py-3 shadow-sm">
                      <div className="flex items-center gap-1">
                        <span className="h-2 w-2 animate-bounce rounded-full bg-[#8696A0] [animation-delay:0ms]"></span>
                        <span className="h-2 w-2 animate-bounce rounded-full bg-[#8696A0] [animation-delay:150ms]"></span>
                        <span className="h-2 w-2 animate-bounce rounded-full bg-[#8696A0] [animation-delay:300ms]"></span>
                      </div>

                      <span className="text-xs text-[#8696A0]">
                        {selectedFriend?.username || selectedFriend?.name} is
                        typing
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <form
                onSubmit={selectedGroup ? sendGroupMessage : sendMessage}
                className="flex shrink-0 flex-col gap-2 border-t border-[#2A3942] bg-[#202C33] p-4"
              >
                {currentFile && (
                  <div className="flex items-center justify-between gap-3 rounded-lg bg-[#2A3942] p-3">
                    <span className="min-w-0 flex-1 truncate text-sm">
                      {currentFile.name}
                    </span>

                    <button
                      type="button"
                      onClick={handleMediaCancel}
                      disabled={currentUploading}
                      className="rounded-lg px-3 py-2 text-sm text-red-400 hover:bg-[#354650] disabled:opacity-50"
                    >
                      Cancel
                    </button>

                    <button
                      type="button"
                      onClick={handleMediaSend}
                      disabled={currentUploading}
                      className="rounded-lg bg-[#00A884] px-4 py-2 text-sm font-medium text-white hover:bg-[#008F72] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {currentUploading ? "Uploading..." : "Send"}
                    </button>
                  </div>
                )}
                {!selectedGroup && (
                  <button
                    type="button"
                    onClick={() => setIsWhisper((previous) => !previous)}
                    className={`self-start rounded-full px-3 py-1.5 text-xs font-medium transition ${
                      isWhisper
                        ? "bg-[#00A884] text-white"
                        : "bg-[#2A3942] text-gray-300 hover:bg-[#354650]"
                    }`}
                  >
                    {isWhisper ? "Whisper Mode ON" : "Enable Whisper Mode"}
                  </button>
                )}
<div className="relative flex items-center gap-3">                  <label className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#2A3942] text-[#00A884] hover:bg-[#354650]">
                    <input
                      type="file"
                      accept="image/*,video/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip"
                      className="hidden"
                      onChange={handleAttachmentChange}
                    />

                    <svg
                      width="21"
                      height="21"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
                    </svg>
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowEmojiPicker((previous) => !previous)}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#2A3942] text-xl hover:bg-[#354650]"
                    title="Add emoji"
                  >
                    😊
                  </button>
                  {showEmojiPicker && (
  <div className="absolute bottom-14 left-14 z-50">
  <EmojiPicker
  onEmojiClick={handleEmojiClick}
  theme="light"
  height={400}
  width={320}
  lazyLoadEmojis
/>
  </div>
)}
                  <input
                    type="text"
                    value={selectedGroup ? groupMessage : newMessage}
                    onChange={
                      selectedGroup
                        ? (e) => setGroupMessage(e.target.value)
                        : handleTyping
                    }
                    placeholder={
                      selectedGroup
                        ? "Message to group..."
                        : "Type a message..."
                    }
                    className="min-w-0 flex-1 rounded-full bg-[#2A3942] px-5 py-3 text-sm outline-none"
                  />

                  <button
                    type="submit"
                    disabled={
                      selectedGroup ? !groupMessage.trim() : !newMessage.trim()
                    }
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#00A884] text-white hover:bg-[#008F72] disabled:opacity-50"
                  >
                    <svg
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="m22 2-7 20-4-9-9-4Z" />
                      <path d="M22 2 11 13" />
                    </svg>
                  </button>
                </div>
              </form>
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center">
              <div className="max-w-md px-6 text-center">
                <h2 className="text-2xl font-semibold">Welcome to WebChat</h2>

                <p className="mt-3 text-sm text-[#8696A0]">
                  Select a friend or group from your chat list to open a
                  conversation.
                </p>
              </div>
            </div>
          )}
        </main>
      </div>
      {showGroupInfo && selectedGroup && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#2A3942] bg-[#202C33]">
            <div className="flex items-center justify-between border-b border-[#2A3942] p-5">
              <div className="relative flex items-center gap-3">
                {" "}
                <h2 className="text-lg font-semibold">Group Info</h2>
                {isGroupAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditGroupName(selectedGroup.name || "");
                      setEditGroupDescription(selectedGroup.description || "");
                      setEditGroupPicture(null);
                      setEditGroupPicturePreview(
                        selectedGroup.groupPictureUrl || "",
                      );
                      setShowEditGroup(true);
                    }}
                    className="rounded-lg bg-[#075E54] px-3 py-1.5 text-sm hover:bg-[#087568]"
                  >
                    Edit
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowGroupInfo(false)}
                className="text-2xl text-[#8696A0] hover:text-white"
              >
                ×
              </button>
            </div>

            <div className="max-h-[75vh] overflow-y-auto p-6">
              <div className="flex flex-col items-center">
                <div className="flex h-28 w-28 items-center justify-center overflow-hidden rounded-full bg-[#075E54] text-3xl font-semibold">
                  {selectedGroup.groupPictureUrl ? (
                    <img
                      src={selectedGroup.groupPictureUrl}
                      alt={selectedGroup.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    selectedGroup.name?.charAt(0).toUpperCase()
                  )}
                </div>

                <h3 className="mt-4 text-xl font-semibold">
                  {selectedGroup.name}
                </h3>

                <p className="mt-1 text-sm text-[#8696A0]">
                  {selectedGroup.members?.length || 0} members
                </p>
              </div>

              <div className="mt-6 rounded-xl bg-[#2A3942] p-4">
                <p className="mb-2 text-xs font-semibold uppercase text-[#00A884]">
                  Description
                </p>
                <p className="text-sm text-[#E9EDEF]">
                  {selectedGroup.description || "No group description"}
                </p>
              </div>

              <div className="mt-6">
                <h3 className="mb-3 font-semibold">Members</h3>

                <div className="space-y-3">
                  {selectedGroup.members?.map((member) => (
                    <div
                      key={member._id || member}
                      className="flex items-center gap-3 rounded-lg p-2"
                    >
                      <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-[#075E54] font-semibold">
                        {member.profilePicture ? (
                          <img
                            src={getPhoto(member.profilePicture)}
                            alt={member.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          member.username?.charAt(0).toUpperCase() || "U"
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          {member.name || "Member"}
                        </p>
                        <p className="text-xs text-[#8696A0]">
                          @{member.username || "user"}
                        </p>
                      </div>

                      {(selectedGroup.admin?._id || selectedGroup.admin) ===
                        (member._id || member) && (
                        <span className="text-xs font-medium text-[#00A884]">
                          Admin
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="mt-6 border-t border-[#3B4A54] pt-4">
              <button
                type="button"
                onClick={async () => {
                  const actionText = isGroupAdmin
                    ? "delete this group for everyone"
                    : "leave this group";

                  const confirmed = window.confirm(
                    `Are you sure you want to ${actionText}?`,
                  );

                  if (!confirmed) return;

                  const success = await deleteOrLeaveGroup(selectedGroup._id);

                  if (success) {
                    setShowGroupInfo(false);
                    setSelectedGroup(null);
                  }
                }}
                className="w-full rounded-lg px-4 py-3 text-left text-sm font-medium text-red-400 hover:bg-[#2A3942]"
              >
                {isGroupAdmin ? "Delete Group" : "Leave Group"}
              </button>
            </div>
          </div>
        </div>
      )}
{(forwardingMessage || forwardingSelectedMessages) && (        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#2A3942] bg-[#202C33]">
            <div className="flex items-center justify-between border-b border-[#2A3942] p-5">
              <h2 className="text-lg font-semibold">{forwardingSelectedMessages
  ? `Forward ${selectedMessages.length} Messages`
  : "Forward Message"}</h2>

              <button
                type="button"
                onClick={() => {
                  setForwardingMessage(null);
                  setForwardReceiver(null);
                }}
                className="text-2xl text-[#8696A0] hover:text-white"
              >
                ×
              </button>
            </div>

            <div className="p-5">
              <p className="mb-3 text-sm text-[#8696A0]">
                Select a friend to forward this message to.
              </p>

              <div className="max-h-64 space-y-2 overflow-y-auto">
                {filteredConnections.length === 0 ? (
                  <p className="py-5 text-center text-sm text-[#8696A0]">
                    No connected friends available.
                  </p>
                ) : (
                  filteredConnections.map((item) => {
                    const friend = item.user;

                    return (
                      <button
                        key={item.requestId}
                        type="button"
                        onClick={() => setForwardReceiver(friend)}
                        className={`flex w-full items-center gap-3 rounded-lg p-3 text-left transition ${
                          forwardReceiver?._id === friend._id
                            ? "bg-[#075E54]"
                            : "hover:bg-[#2A3942]"
                        }`}
                      >
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#075E54] font-semibold text-white">
                          {friend.profilePicture ? (
                            <img
                              src={getPhoto(friend.profilePicture)}
                              alt={friend.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            friend.username?.charAt(0).toUpperCase() ||
                            friend.name?.charAt(0).toUpperCase() ||
                            "U"
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-white">
                            {friend.name}
                          </p>

                          <p className="truncate text-xs text-[#8696A0]">
                            @{friend.username || "user"}
                          </p>
                        </div>

                        {forwardReceiver?._id === friend._id && (
                          <span className="text-sm font-semibold text-[#00A884]">
                            ✓ Selected
                          </span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>

              <button
                type="button"
                onClick={handleForwardMessage}
                disabled={!forwardReceiver || forwardingLoading}
                className="mt-5 w-full rounded-lg bg-[#00A884] py-3 font-semibold text-white transition hover:bg-[#008F72] disabled:cursor-not-allowed disabled:opacity-40"
              >
{forwardingLoading
  ? "Forwarding..."
  : forwardingSelectedMessages
    ? "Forward Selected Messages"
    : "Forward Message"}              </button>
            </div>
          </div>
        </div>
      )}
      {showEditGroup && selectedGroup && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();

              if (!editGroupName.trim()) return;

              const formData = new FormData();
              formData.append("name", editGroupName.trim());
              formData.append("description", editGroupDescription.trim());

              if (editGroupPicture) {
                formData.append("groupPicture", editGroupPicture);
              }

              setGroupUpdating(true);

              const success = await updateGroup(selectedGroup._id, formData);

              setGroupUpdating(false);

              if (success) {
                setShowEditGroup(false);
              }
            }}
            className="w-full max-w-md overflow-hidden rounded-2xl border border-[#2A3942] bg-[#202C33]"
          >
            <div className="flex items-center justify-between border-b border-[#2A3942] p-5">
              <h2 className="text-lg font-semibold">Edit Group</h2>

              <button
                type="button"
                onClick={() => setShowEditGroup(false)}
                className="text-2xl text-[#8696A0] hover:text-white"
              >
                ×
              </button>
            </div>

            <div className="space-y-4 p-5">
              <div className="flex flex-col items-center">
                <div className="h-24 w-24 overflow-hidden rounded-full bg-[#075E54]">
                  {editGroupPicturePreview ? (
                    <img
                      src={editGroupPicturePreview}
                      alt="Group"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-3xl">
                      {editGroupName.charAt(0).toUpperCase()}
                    </div>
                  )}
                </div>

                <label className="mt-3 cursor-pointer text-sm text-[#00A884]">
                  Change group picture
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];

                      if (!file) return;

                      if (
                        !["image/jpeg", "image/png", "image/webp"].includes(
                          file.type,
                        )
                      ) {
                        alert("Please select a JPG, PNG or WEBP image.");
                        e.target.value = "";
                        return;
                      }

                      if (file.size > 5 * 1024 * 1024) {
                        alert("Image size must be less than 5 MB.");
                        e.target.value = "";
                        return;
                      }

                      setEditGroupPicture(file);
                      setEditGroupPicturePreview(URL.createObjectURL(file));
                    }}
                  />
                </label>
              </div>

              <div>
                <label className="mb-2 block text-sm text-[#8696A0]">
                  Group name
                </label>
                <input
                  type="text"
                  maxLength={50}
                  required
                  value={editGroupName}
                  onChange={(e) => setEditGroupName(e.target.value)}
                  className="w-full rounded-lg border border-[#3B4A54] bg-[#2A3942] px-3 py-2 text-white outline-none focus:border-[#00A884]"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm text-[#8696A0]">
                  Description
                </label>
                <textarea
                  maxLength={200}
                  rows={3}
                  value={editGroupDescription}
                  onChange={(e) => setEditGroupDescription(e.target.value)}
                  placeholder="Add a group description..."
                  className="w-full resize-none rounded-lg border border-[#3B4A54] bg-[#2A3942] px-3 py-2 text-white outline-none focus:border-[#00A884]"
                />
                <p className="mt-1 text-right text-xs text-[#8696A0]">
                  {editGroupDescription.length}/200
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-3 border-t border-[#2A3942] p-5">
              <button
                type="button"
                onClick={() => setShowEditGroup(false)}
                className="rounded-lg px-4 py-2 text-sm text-[#8696A0] hover:bg-[#2A3942]"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={groupUpdating || !editGroupName.trim()}
                className="rounded-lg bg-[#00A884] px-5 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                {groupUpdating ? "Saving..." : "Save"}
              </button>
            </div>
          </form>
        </div>
      )}
      {previewMedia && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95 p-4"
          onClick={() => setPreviewMedia(null)}
        >
          <button
            type="button"
            onClick={() => setPreviewMedia(null)}
            className="absolute right-6 top-4 z-[101] text-4xl text-white hover:text-[#00A884]"
            aria-label="Close preview"
          >
            ×
          </button>

          {previewMedia.type === "image" ? (
            <img
              src={previewMedia.url}
              alt="Full screen preview"
              className="max-h-full max-w-full object-contain"
              onClick={(e) => e.stopPropagation()}
            />
          ) : (
            <video
              src={previewMedia.url}
              controls
              autoPlay
              className="max-h-full max-w-full"
              onClick={(e) => e.stopPropagation()}
            />
          )}
        </div>
      )}

      {showGroupModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#2A3942] bg-[#202C33] p-5">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-xl font-semibold text-white">
                Create New Group
              </h2>

              <button
                type="button"
                onClick={() => {
                  setShowGroupModal(false);
                  setGroupPicture(null);
                  setGroupPicturePreview("");
                }}
                className="text-2xl text-[#8696A0]"
              >
                ×
              </button>
            </div>

            <div className="mb-5 flex flex-col items-center">
              <div className="relative flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border-2 border-[#00A884] bg-[#075E54]">
                {groupPicturePreview ? (
                  <img
                    src={groupPicturePreview}
                    alt="Group preview"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <svg
                    width="38"
                    height="38"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="text-white"
                  >
                    <circle cx="9" cy="8" r="4" />
                    <path d="M17 11a4 4 0 1 0-2-7" />
                    <path d="M3 21v-2a6 6 0 0 1 12 0v2" />
                    <path d="M19 15v6M16 18h6" />
                  </svg>
                )}
              </div>

              <label className="mt-3 cursor-pointer rounded-lg bg-[#075E54] px-4 py-2 text-sm font-medium text-white hover:bg-[#008F72]">
                {groupPicture ? "Change Picture" : "Add Group Picture"}

                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];

                    if (!file) return;

                    if (
                      !["image/jpeg", "image/png", "image/webp"].includes(
                        file.type,
                      )
                    ) {
                      alert("Please select a JPG, PNG or WEBP image.");
                      e.target.value = "";
                      return;
                    }

                    if (file.size > 5 * 1024 * 1024) {
                      alert("Image must not exceed 5 MB.");
                      e.target.value = "";
                      return;
                    }

                    setGroupPicture(file);
                    setGroupPicturePreview(URL.createObjectURL(file));
                    e.target.value = "";
                  }}
                />
              </label>

              {groupPicture && (
                <button
                  type="button"
                  onClick={() => {
                    URL.revokeObjectURL(groupPicturePreview);
                    setGroupPicture(null);
                    setGroupPicturePreview("");
                  }}
                  className="mt-2 text-xs text-red-400 hover:text-red-300"
                >
                  Remove Picture
                </button>
              )}
            </div>

            <input
              type="text"
              placeholder="Enter group name"
              value={groupName}
              maxLength={50}
              onChange={(e) => setGroupName(e.target.value)}
              className="mb-4 w-full rounded-lg bg-[#2A3942] px-4 py-3 text-white outline-none"
            />

            <h3 className="mb-3 text-sm font-semibold text-[#AEBAC1]">
              Select group members
            </h3>

            <div className="max-h-64 space-y-2 overflow-y-auto">
              {filteredConnections.length === 0 ? (
                <p className="py-4 text-center text-sm text-[#8696A0]">
                  No connected friends available.
                </p>
              ) : (
                filteredConnections.map((item) => {
                  const friend = item.user;
                  const isSelected = selectedMembers.includes(friend._id);

                  return (
                    <label
                      key={item.requestId}
                      className="flex cursor-pointer items-center gap-3 rounded-lg p-3 hover:bg-[#2A3942]"
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => {
                          setSelectedMembers((previous) =>
                            isSelected
                              ? previous.filter((id) => id !== friend._id)
                              : [...previous, friend._id],
                          );
                        }}
                        className="h-4 w-4 accent-[#00A884]"
                      />

                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#075E54] font-semibold text-white">
                        {friend.username?.charAt(0).toUpperCase() || "U"}
                      </div>

                      <div>
                        <p className="text-sm font-medium text-white">
                          {friend.name}
                        </p>
                        <p className="text-xs text-[#8696A0]">
                          @{friend.username}
                        </p>
                      </div>
                    </label>
                  );
                })
              )}
            </div>

            <button
              type="button"
              disabled={!groupName.trim() || selectedMembers.length === 0}
              onClick={async () => {
                const success = await createGroup(
                  groupName,
                  selectedMembers,
                  groupPicture,
                );

                if (success) {
                  if (groupPicturePreview) {
                    URL.revokeObjectURL(groupPicturePreview);
                  }

                  setGroupName("");
                  setSelectedMembers([]);
                  setGroupPicture(null);
                  setGroupPicturePreview("");
                  setShowGroupModal(false);
                }
              }}
              className="mt-5 w-full rounded-lg bg-[#00A884] py-3 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              Create Group
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default DesktopChat;
