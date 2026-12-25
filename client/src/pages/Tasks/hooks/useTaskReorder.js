import { useCallback, useRef } from "react";
import axios from "axios";
import toast from "react-hot-toast";

// Drag-and-drop order of the Tasks list.
// The server keeps the order per user, so a drag only changes the list of the
// signed-in user. Used by the desktop table (moveTask) and the mobile cards
// (saveTaskOrder).
export const useTaskReorder = ({ tasksData, setTasksData, refetchTasks }) => {
  const tasksRef = useRef(tasksData);
  tasksRef.current = tasksData;

  const refetchRef = useRef(refetchTasks);
  refetchRef.current = refetchTasks;

  // Saves run one after another, so a quick second drag
  // can never be overtaken by the request of the first one.
  const queueRef = useRef(Promise.resolve());

  // nextTasks: the visible tasks in their new sequence
  const saveTaskOrder = useCallback(
    (nextTasks) => {
      if (!Array.isArray(nextTasks) || nextTasks.length < 2) return;

      // Show the new order straight away
      setTasksData(nextTasks);

      const orderedIds = nextTasks.map((task) => task._id);

      queueRef.current = queueRef.current.then(async () => {
        try {
          await axios.put(
            `${process.env.REACT_APP_API_URL}/api/v1/tasks/reorder`,
            { orderedIds },
          );
        } catch (error) {
          console.log(error);
          toast.error(
            error?.response?.data?.message || "Could not save the new order",
          );
          // Go back to the order the server has
          refetchRef.current?.();
        }
      });
    },
    [setTasksData],
  );

  // Move one visible task to the position of another one
  const moveTask = useCallback(
    (fromId, toId) => {
      const current = tasksRef.current || [];
      const fromIndex = current.findIndex((task) => task._id === fromId);
      const toIndex = current.findIndex((task) => task._id === toId);

      if (fromIndex === -1 || toIndex === -1 || fromIndex === toIndex) return;

      const next = [...current];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);

      saveTaskOrder(next);
    },
    [saveTaskOrder],
  );

  return { saveTaskOrder, moveTask };
};
