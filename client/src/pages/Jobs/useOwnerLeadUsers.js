import { useCallback, useEffect, useState } from "react";
import axios from "axios";

const API = `${process.env.REACT_APP_API_URL}/api/v1/client/owner-lead/users`;

// The users an admin allowed as job Owner and job Lead: [{ _id, name }].
// `loaded` turns true after the first answer, also a failed one.
export function useOwnerLeadUsers() {
  const [ownerUsers, setOwnerUsers] = useState([]);
  const [leadUsers, setLeadUsers] = useState([]);
  const [loaded, setLoaded] = useState(false);

  const applyLists = useCallback((data) => {
    setOwnerUsers(data?.ownerUsers || []);
    setLeadUsers(data?.leadUsers || []);
  }, []);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const { data } = await axios.get(API);
        if (!cancelled && data?.success) applyLists(data);
      } catch (error) {
        console.log(error);
      } finally {
        if (!cancelled) setLoaded(true);
      }
    };

    load();

    return () => {
      cancelled = true;
    };
  }, [applyLists]);

  // Admin only. Takes arrays of user ids, throws when the server refuses.
  const saveOwnerLeadUsers = useCallback(
    async ({ ownerUsers, leadUsers }) => {
      const { data } = await axios.put(API, { ownerUsers, leadUsers });
      if (data?.success) applyLists(data);
      return data;
    },
    [applyLists],
  );

  return { ownerUsers, leadUsers, loaded, saveOwnerLeadUsers };
}

// Names for a dropdown: the admin's list, or every job user while no list is set.
export const roleUserNames = (roleUsers, allUserNames) =>
  roleUsers?.length > 0 ? roleUsers.map((user) => user.name) : allUserNames || [];

// Same for a dropdown that lists user objects ({ _id, name }).
export const roleUserList = (roleUsers, allUsers) =>
  roleUsers?.length > 0 ? roleUsers : allUsers || [];
