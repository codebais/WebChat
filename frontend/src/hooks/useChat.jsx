import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import socket from "../socket";
import { API_URL, BASE_URL } from "../config/api";
function useChat() {
  const navigate = useNavigate();

  const [myProfile, setMyProfile] = useState(null);
  const [connections, setConnections] = useState([]);
  const [requestCount, setRequestCount] = useState(0);
  const [groups, setGroups] = useState([]);
  const [selectedFriend, setSelectedFriend] = useState(null);
  const [search, setSearch] = useState("");
  const [selectedGroup, setSelectedGroup] = useState(null);
  const [groupMessages, setGroupMessages] = useState([]);
  const [groupMessage, setGroupMessage] = useState("");
  const [groupLoading, setGroupLoading] = useState(false);
  const [groupSelectedFile, setGroupSelectedFile] = useState(null);
  const [groupUploading, setGroupUploading] = useState(false);
  const [groupMediaUrls, setGroupMediaUrls] = useState({});
  const [messages, setMessages] = useState([]);
  const [mediaUrls, setMediaUrls] = useState({});
  const [messageStatuses, setMessageStatuses] = useState({});
  const [newMessage, setNewMessage] = useState("");
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [chatError, setChatError] = useState("");
  const [friendTyping, setFriendTyping] = useState(false);
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [isWhisper, setIsWhisper] = useState(false);
  const typingTimeout = useRef(null);
  const messagesContainerRef = useRef(null);

  const addGroupPictureUrl = async (group, token) => {
    if (!group.groupPictureKey) return group;

    try {
      const response = await fetch(
        `${API_URL}/groups/${group._id}/picture-url`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      );

      if (!response.ok) return group;

      const data = await response.json();

      return {
        ...group,
        groupPictureUrl: data.pictureUrl,
      };
    } catch (error) {
      console.error("Group picture loading error:", error);
      return group;
    }
  };

  useEffect(() => {
    const loadData = async () => {
      const token = localStorage.getItem("token");

      if (!token) {
        navigate("/login");
        setLoading(false);
        return;
      }

      const headers = {
        Authorization: `Bearer ${token}`,
      };

      try {
        const profileRes = await fetch(`${API_URL}/profile/me`, { headers });

        const requestsRes = await fetch(`${API_URL}/users/requests/received`, {
          headers,
        });

        const connectionsRes = await fetch(`${API_URL}/users/connections`, {
          headers,
        });

        const groupsRes = await fetch(`${API_URL}/groups`, { headers });

        if (
          profileRes.status === 401 ||
          requestsRes.status === 401 ||
          connectionsRes.status === 401 ||
          groupsRes.status === 401
        ) {
          localStorage.removeItem("token");
          localStorage.removeItem("email");
          localStorage.removeItem("username");
          navigate("/login");
          return;
        }

        if (
          !profileRes.ok ||
          !requestsRes.ok ||
          !connectionsRes.ok ||
          !groupsRes.ok
        ) {
          throw new Error("Unable to load data");
        }

        const profileData = await profileRes.json();
        const requestsData = await requestsRes.json();
        const connectionsData = await connectionsRes.json();
        const groupsData = await groupsRes.json();

        setMyProfile({
          ...profileData.user,
          _id: profileData.user.id,
        });

        setRequestCount(requestsData.requests.length);
        setConnections(connectionsData.connections);

        const groupsWithPictures = await Promise.all(
          groupsData.groups.map((group) => addGroupPictureUrl(group, token)),
        );

        setGroups(groupsWithPictures);
      } catch (error) {
        console.log(error);
        setChatError(error.message);
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [navigate]);

  useEffect(() => {
    const token = localStorage.getItem("token");

    if (!token) return;

    socket.auth = { token };
    socket.connect();

    const handleConnectError = (error) => {
      console.log("Socket error:", error.message);
    };

    socket.on("connect_error", handleConnectError);

    return () => {
      socket.off("connect_error", handleConnectError);
      socket.disconnect();
    };
  }, []);

  useEffect(() => {
    const handleOnlineUsers = (users) => {
      setOnlineUsers(users);
    };

    const handleUserStatus = ({ userId, isOnline }) => {
      setOnlineUsers((previous) => {
        if (isOnline) {
          return previous.includes(userId) ? previous : [...previous, userId];
        }

        return previous.filter((id) => id !== userId);
      });
    };

    socket.on("online_users", handleOnlineUsers);
    socket.on("user_status", handleUserStatus);

    return () => {
      socket.off("online_users", handleOnlineUsers);
      socket.off("user_status", handleUserStatus);
    };
  }, []);

  useEffect(() => {
    if (!selectedFriend) {
      setMessages([]);
      return;
    }

    const loadMessages = async () => {
      const token = localStorage.getItem("token");

      try {
        const response = await fetch(
          `${API_URL}/messages/${selectedFriend._id}`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          },
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message);
        }

        setMessages(data.messages);
      } catch (error) {
        console.log(error);
        setChatError(error.message);
      }
    };

    setMessages([]);
    setChatError("");
    setFriendTyping(false);
    loadMessages();
  }, [selectedFriend]);

  useEffect(() => {
    if (!selectedGroup) {
      setGroupMessages([]);
      return;
    }

    const loadGroupMessages = async () => {
      const token = localStorage.getItem("token");

      setGroupLoading(true);
      setGroupMessages([]);

      try {
        const response = await fetch(
          `${API_URL}/groups/${selectedGroup._id}/messages`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          },
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Unable to load group messages");
        }

        setGroupMessages(data.messages);
      } catch (error) {
        console.error("Group messages error:", error);
        setChatError(error.message);
      } finally {
        setGroupLoading(false);
      }
    };

    loadGroupMessages();
  }, [selectedGroup]);

  useEffect(() => {
    if (!selectedGroup || groupMessages.length === 0) {
      setGroupMediaUrls({});
      return;
    }

    const loadGroupMedia = async () => {
      const token = localStorage.getItem("token");

      const mediaMessages = groupMessages.filter(
        (message) => message.mediaKey && message.mediaType,
      );

      const urls = {};

      await Promise.all(
        mediaMessages.map(async (message) => {
          try {
            const response = await fetch(
              `${API_URL}/groups/media/${message._id}/url`,
              {
                headers: {
                  Authorization: `Bearer ${token}`,
                },
              },
            );

            const data = await response.json();

            if (response.ok) {
              urls[message._id] = data.mediaUrl;
            }
          } catch (error) {
            console.error("Group media URL error:", error);
          }
        }),
      );

      setGroupMediaUrls((previous) => ({
        ...previous,
        ...urls,
      }));
    };

    loadGroupMedia();
  }, [selectedGroup, groupMessages]);

  useEffect(() => {
    const token = localStorage.getItem("token");

    if (!token || messages.length === 0) return;

    let cancelled = false;
    const createdUrls = [];

    const loadMedia = async () => {
      for (const message of messages) {
        if (!message.mediaKey || mediaUrls[message._id]) continue;

        try {
          const response = await fetch(
            `${API_URL}/messages/media/${message._id}/url`,
            {
              headers: {
                Authorization: `Bearer ${token}`,
              },
            },
          );

          const data = await response.json();

          if (!response.ok) {
            throw new Error(data.message || "Unable to load media.");
          }

          let mediaUrl = data.mediaUrl;

          if (data.localStorage) {
            const fileResponse = await fetch(`${BASE_URL}${data.mediaUrl}`, {
              headers: {
                Authorization: `Bearer ${token}`,
              },
            });

            if (!fileResponse.ok) {
              throw new Error("Unable to download local media.");
            }

            const blob = await fileResponse.blob();
            mediaUrl = URL.createObjectURL(blob);
            createdUrls.push(mediaUrl);
          }

          if (!cancelled) {
            setMediaUrls((previous) => ({
              ...previous,
              [message._id]: mediaUrl,
            }));
          }
        } catch (error) {
          console.error("Media loading error:", error.message);
        }
      }
    };

    loadMedia();

    return () => {
      cancelled = true;
      createdUrls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [messages]);

  useEffect(() => {
    if (!selectedFriend) return;

    const markMessagesRead = () => {
      socket.emit("mark_messages_read", {
        senderId: selectedFriend._id,
      });
    };

    if (socket.connected) {
      markMessagesRead();
    }

    socket.on("connect", markMessagesRead);

    return () => {
      socket.off("connect", markMessagesRead);
    };
  }, [selectedFriend]);

  useEffect(() => {
    if (!selectedFriend || !myProfile) return;

    const handleMessage = (message) => {
      const senderId = message.sender?._id || message.sender;
      const receiverId = message.receiver?._id || message.receiver;

      const myId = myProfile._id;
      const friendId = selectedFriend._id;

      if (
        (senderId === myId && receiverId === friendId) ||
        (senderId === friendId && receiverId === myId)
      ) {
        setMessages((oldMessages) => {
          const alreadyAdded = oldMessages.some(
            (item) => item._id === message._id,
          );

          if (alreadyAdded) return oldMessages;

          return [...oldMessages, message];
        });

        if (senderId === friendId && socket.connected) {
          socket.emit("mark_messages_read", {
            senderId: friendId,
          });
        }
      }
    };

    socket.on("new_message", handleMessage);

    return () => {
      socket.off("new_message", handleMessage);
    };
  }, [selectedFriend, myProfile]);

  useEffect(() => {
    const handleMessageDeleted = ({ messageId, action }) => {
      if (action === "delete_for_me") {
        setMessages((previous) =>
          previous.filter((message) => message._id !== messageId),
        );

        setMediaUrls((previous) => {
          const updated = { ...previous };
          delete updated[messageId];
          return updated;
        });
      }

      if (action === "delete_for_everyone") {
        setMessages((previous) =>
          previous.map((message) =>
            message._id === messageId
              ? {
                  ...message,
                  text: "",
                  mediaType: null,
                  mediaKey: "",
                  mediaUrl: "",
                  mediaName: "",
                  isDeletedForEveryone: true,
                }
              : message,
          ),
        );

        setMediaUrls((previous) => {
          const updated = { ...previous };
          delete updated[messageId];
          return updated;
        });
      }
    };

    socket.on("message_deleted", handleMessageDeleted);

    return () => {
      socket.off("message_deleted", handleMessageDeleted);
    };
  }, []);

  useEffect(() => {
    if (!selectedFriend) {
      setFriendTyping(false);
      return;
    }

    const handleTyping = (data) => {
      if (data.senderId === selectedFriend._id) {
        setFriendTyping(true);
      }
    };

    const handleStopTyping = (data) => {
      if (data.senderId === selectedFriend._id) {
        setFriendTyping(false);
      }
    };

    socket.on("user_typing", handleTyping);
    socket.on("user_stopped_typing", handleStopTyping);

    return () => {
      socket.off("user_typing", handleTyping);
      socket.off("user_stopped_typing", handleStopTyping);
    };
  }, [selectedFriend]);

  useEffect(() => {
    const handleMessageStatus = ({ messageId, status }) => {
      setMessageStatuses((previous) => ({
        ...previous,
        [messageId]: status,
      }));
    };

    socket.on("message_status", handleMessageStatus);

    return () => {
      socket.off("message_status", handleMessageStatus);
    };
  }, []);

  useEffect(() => {
    const handleMessagesRead = ({ readerId }) => {
      if (readerId !== selectedFriend?._id) return;

      setMessages((previous) =>
        previous.map((message) => {
          const senderId = message.sender?._id || message.sender;

          if (senderId === myProfile?._id) {
            return { ...message, isRead: true };
          }

          return message;
        }),
      );
    };

    socket.on("messages_read", handleMessagesRead);

    return () => {
      socket.off("messages_read", handleMessagesRead);
    };
  }, [selectedFriend, myProfile]);
  useEffect(() => {
    const handleWhisperViewed = ({ messageIds, expiresAt }) => {
      setMessages((previous) =>
        previous.map((message) =>
          messageIds.includes(message._id)
            ? { ...message, viewedAt: new Date(), expiresAt }
            : message,
        ),
      );
    };

    const handleWhisperExpired = ({ messageId }) => {
      setMessages((previous) =>
        previous.filter((message) => message._id !== messageId),
      );
    };

    socket.on("whisper_viewed", handleWhisperViewed);
    socket.on("whisper_expired", handleWhisperExpired);

    return () => {
      socket.off("whisper_viewed", handleWhisperViewed);
      socket.off("whisper_expired", handleWhisperExpired);
    };
  }, []);
  useEffect(() => {
    const showError = (data) => {
      setChatError(data.message);
    };

    socket.on("message_error", showError);

    return () => {
      socket.off("message_error", showError);
    };
  }, []);

  useEffect(() => {
    if (messagesContainerRef.current) {
      messagesContainerRef.current.scrollTop =
        messagesContainerRef.current.scrollHeight;
    }
  }, [messages, groupMessages, friendTyping, selectedFriend, selectedGroup]);

  useEffect(() => {
    const handleNewGroup = async (group) => {
      const token = localStorage.getItem("token");

      const groupWithPicture = token
        ? await addGroupPictureUrl(group, token)
        : group;

      setGroups((previous) => {
        const exists = previous.some(
          (item) => item._id === groupWithPicture._id,
        );

        if (exists) {
          return previous.map((item) =>
            item._id === groupWithPicture._id
              ? { ...item, ...groupWithPicture }
              : item,
          );
        }

        return [groupWithPicture, ...previous];
      });
    };

    socket.on("new_group", handleNewGroup);

    return () => {
      socket.off("new_group", handleNewGroup);
    };
  }, []);

  useEffect(() => {
    const handleUpdatedGroup = async (group) => {
      const token = localStorage.getItem("token");

      const groupWithPicture = token
        ? await addGroupPictureUrl(group, token)
        : group;

      setGroups((previous) =>
        previous.map((item) =>
          item._id === groupWithPicture._id
            ? { ...item, ...groupWithPicture }
            : item,
        ),
      );

      setSelectedGroup((previous) =>
        previous?._id === groupWithPicture._id
          ? { ...previous, ...groupWithPicture }
          : previous,
      );
    };

    socket.on("updated_group", handleUpdatedGroup);

    return () => {
      socket.off("updated_group", handleUpdatedGroup);
    };
  }, []);
  useEffect(() => {
    const handleGroupRemoved = ({ groupId }) => {
      setGroups((previous) =>
        previous.filter((group) => group._id !== groupId),
      );

      setSelectedGroup((previous) =>
        previous?._id === groupId ? null : previous,
      );

      setGroupMessages([]);
    };

    socket.on("group_deleted", handleGroupRemoved);
    socket.on("group_left", handleGroupRemoved);

    return () => {
      socket.off("group_deleted", handleGroupRemoved);
      socket.off("group_left", handleGroupRemoved);
    };
  }, []);
  useEffect(() => {
    const handleGroupMessage = (message) => {
      const messageGroupId = message.group?._id || message.group;

      if (messageGroupId !== selectedGroup?._id) return;

      setGroupMessages((previous) => {
        const exists = previous.some((item) => item._id === message._id);

        if (exists) return previous;

        return [...previous, message];
      });
    };

    socket.on("new_group_message", handleGroupMessage);

    return () => {
      socket.off("new_group_message", handleGroupMessage);
    };
  }, [selectedGroup]);

  const openGroup = (group) => {
    setSelectedFriend(null);
    setSelectedGroup(group);
    setMessages([]);
    setGroupMessages([]);
    setGroupMessage("");
    setChatError("");
  };

  const getPhoto = (picture) => {
    if (!picture) return "";

    return `${BASE_URL}${picture}`;
  };

  const filteredConnections = connections.filter((item) => {
    const friend = item.user;

    const name = friend.name || "";
    const username = friend.username || "";

    return `${name} ${username}`.toLowerCase().includes(search.toLowerCase());
  });

  const handleTyping = (e) => {
    const text = e.target.value;

    setNewMessage(text);

    if (!selectedFriend || !socket.connected) return;

    if (!text.trim()) {
      clearTimeout(typingTimeout.current);

      socket.emit("stop_typing", {
        receiverId: selectedFriend._id,
      });

      return;
    }

    socket.emit("typing", {
      receiverId: selectedFriend._id,
    });

    clearTimeout(typingTimeout.current);

    const receiverId = selectedFriend._id;

    typingTimeout.current = setTimeout(() => {
      socket.emit("stop_typing", {
        receiverId,
      });
    }, 1000);
  };

  const handleFileSelect = (e) => {
    const file = e.target.files[0];

    if (!file) return;

    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/gif",
      "video/mp4",
      "video/webm",
      "video/quicktime",
      "application/pdf",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/vnd.ms-excel",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "application/vnd.ms-powerpoint",
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      "text/plain",
      "text/csv",
      "application/zip",
      "application/x-zip-compressed",
    ];

    if (!allowedTypes.includes(file.type)) {
      setChatError("This file type is not supported.");
      e.target.value = "";
      return;
    }

    if (file.size > 50 * 1024 * 1024) {
      setChatError("File size must not exceed 50 MB.");
      e.target.value = "";
      return;
    }

    setSelectedFile(file);
    setChatError("");
  };

  const sendMedia = async () => {
    if (!selectedFile || !selectedFriend || uploading) return;

    const token = localStorage.getItem("token");

    if (!token) {
      navigate("/login");
      return;
    }

    setUploading(true);
    setChatError("");

    const formData = new FormData();
    formData.append("media", selectedFile);

    try {
      const response = await fetch(
        `${API_URL}/messages/upload/${selectedFriend._id}`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
          },
          body: formData,
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Media upload failed.");
      }

      setSelectedFile(null);
    } catch (error) {
      setChatError(error.message);
    } finally {
      setUploading(false);
    }
  };

  const createGroup = async (groupName, selectedMembers, groupPicture) => {
    const token = localStorage.getItem("token");

    if (!token) {
      navigate("/login");
      return false;
    }

    try {
      const formData = new FormData();

      formData.append("name", groupName.trim());
      formData.append("members", JSON.stringify(selectedMembers));

      if (groupPicture) {
        formData.append("groupPicture", groupPicture);
      }

      const response = await fetch(`${API_URL}/groups`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to create group");
      }

      const groupWithPicture = await addGroupPictureUrl(data.group, token);

      setGroups((previous) => {
        const exists = previous.some(
          (group) => group._id === groupWithPicture._id,
        );

        if (exists) {
          return previous.map((group) =>
            group._id === groupWithPicture._id
              ? { ...group, ...groupWithPicture }
              : group,
          );
        }

        return [groupWithPicture, ...previous];
      });

      setChatError("");
      return true;
    } catch (error) {
      setChatError(error.message);
      return false;
    }
  };
  const updateGroup = async (groupId, formData) => {
    const token = localStorage.getItem("token");

    if (!token) {
      navigate("/login");
      return false;
    }

    try {
      const response = await fetch(`${API_URL}/groups/${groupId}`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to update group.");
      }

      const groupWithPicture = await addGroupPictureUrl(data.group, token);

      setGroups((previous) =>
        previous.map((group) =>
          group._id === groupId ? { ...group, ...groupWithPicture } : group,
        ),
      );

      setSelectedGroup((previous) =>
        previous?._id === groupId
          ? { ...previous, ...groupWithPicture }
          : previous,
      );

      setChatError("");
      return true;
    } catch (error) {
      setChatError(error.message);
      return false;
    }
  };

  const deleteMessage = async (messageId, action) => {
    const token = localStorage.getItem("token");

    try {
      const response = await fetch(`${API_URL}/messages/${messageId}/delete`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to delete message.");
      }

      setChatError("");
      return true;
    } catch (error) {
      setChatError(error.message);
      return false;
    }
  };

  const forwardMessage = async (messageId, receiverId) => {
    const token = localStorage.getItem("token");

    try {
      const response = await fetch(`${API_URL}/messages/${messageId}/forward`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ receiverId }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to forward message.");
      }

      setChatError("");
      return true;
    } catch (error) {
      setChatError(error.message);
      return false;
    }
  };

  const deleteOrLeaveGroup = async (groupId) => {
    const token = localStorage.getItem("token");

    try {
      const response = await fetch(`${API_URL}/groups/${groupId}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to delete or leave group.");
      }

      setChatError("");
      return true;
    } catch (error) {
      setChatError(error.message);
      return false;
    }
  };
  const sendMessage = (e) => {
    e.preventDefault();

    if (!newMessage.trim() || !selectedFriend) return;

    if (!socket.connected) {
      setChatError("Not connected. Please try again.");
      return;
    }

    clearTimeout(typingTimeout.current);

    socket.emit("stop_typing", {
      receiverId: selectedFriend._id,
    });

    socket.emit("send_message", {
      receiverId: selectedFriend._id,
      text: newMessage,
      isWhisper,
    });

    setNewMessage("");
    setIsWhisper(false);
    setChatError("");
  };

  const sendGroupMessage = async (e) => {
    e.preventDefault();

    if (!groupMessage.trim() || !selectedGroup) return;

    const token = localStorage.getItem("token");

    if (!token) {
      navigate("/login");
      return;
    }

    try {
      const response = await fetch(
        `${API_URL}/groups/${selectedGroup._id}/messages`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            text: groupMessage,
          }),
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to send group message");
      }

      setGroupMessages((previous) => {
        const exists = previous.some(
          (message) => message._id === data.groupMessage._id,
        );

        return exists ? previous : [...previous, data.groupMessage];
      });

      setGroupMessage("");
      setChatError("");
    } catch (error) {
      setChatError(error.message);
    }
  };

  const sendGroupMedia = async () => {
    if (!selectedGroup || !groupSelectedFile) return;

    const token = localStorage.getItem("token");
    const formData = new FormData();

    formData.append("media", groupSelectedFile);

    setGroupUploading(true);
    setChatError("");

    try {
      const response = await fetch(
        `${API_URL}/groups/${selectedGroup._id}/upload`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
          },
          body: formData,
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Group media upload failed");
      }

      setGroupMessages((previous) => {
        const exists = previous.some(
          (item) => item._id === data.groupMessage._id,
        );

        if (exists) return previous;

        return [...previous, data.groupMessage];
      });

      setGroupSelectedFile(null);
    } catch (error) {
      console.error("Group media upload error:", error);
      setChatError(error.message);
    } finally {
      setGroupUploading(false);
    }
  };

  return {
    navigate,
    myProfile,
    connections,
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
    setNewMessage,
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
  };
}

export default useChat;
