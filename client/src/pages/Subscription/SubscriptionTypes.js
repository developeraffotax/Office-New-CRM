import axios from "axios";
import React, { useState } from "react";
import toast from "react-hot-toast";
import Swal from "sweetalert2";
import { AiTwotoneDelete } from "react-icons/ai";
import { IoClose } from "react-icons/io5";
import { MdOutlineModeEditOutline } from "react-icons/md";
import { TbLoader2 } from "react-icons/tb";
import { style } from "../../utlis/CommonStyle";
import { useEscapeKey } from "../../utlis/useEscapeKey";
import { departments } from "../Jobs/constants";
import { DEFAULT_TYPE_COLOR, getReadableTextColor } from "./TypeChips";

const TYPES_URL = `${process.env.REACT_APP_API_URL}/api/v1/subscriptions/types`;

const COLORS = [
  "#254e7f",
  "#0ea5e9",
  "#14b8a6",
  "#22c55e",
  "#eab308",
  "#f97316",
  "#ef4444",
  "#ec4899",
  "#8b5cf6",
  "#6b7280",
];

// The departments of the Jobs page, without its "All" filter entry.
const JOB_DEPARTMENTS = departments.filter((name) => name !== "All");

// Admin popup to add, rename, recolour and delete subscription types.
// `types` comes from the page; `onChanged` makes the page load them again.
export default function SubscriptionTypes({ types = [], onClose, onChanged }) {
  const [name, setName] = useState("");
  const [color, setColor] = useState(DEFAULT_TYPE_COLOR);
  const [editingId, setEditingId] = useState("");
  const [saving, setSaving] = useState(false);
  const [addingDefaults, setAddingDefaults] = useState(false);

  // Escape on the delete confirmation closes only the confirmation.
  useEscapeKey(() => {
    if (!Swal.isVisible()) onClose();
  });

  const existingNames = new Set(types.map((type) => type.name.toLowerCase()));
  const missingDepartments = JOB_DEPARTMENTS.filter(
    (department) => !existingNames.has(department.toLowerCase())
  );

  const resetForm = () => {
    setName("");
    setColor(DEFAULT_TYPE_COLOR);
    setEditingId("");
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!name.trim() || saving) return;

    setSaving(true);
    try {
      if (editingId) {
        await axios.put(`${TYPES_URL}/${editingId}`, { name, color });
        toast.success("Type updated!");
      } else {
        await axios.post(TYPES_URL, { name, color });
        toast.success("Type added!");
      }
      resetForm();
      await onChanged();
    } catch (error) {
      console.log(error);
      toast.error(error?.response?.data?.message || "Could not save the type!");
    } finally {
      setSaving(false);
    }
  };

  const handleAddDepartments = async () => {
    if (addingDefaults) return;

    setAddingDefaults(true);
    try {
      const results = await Promise.allSettled(
        missingDepartments.map((department) =>
          axios.post(TYPES_URL, { name: department })
        )
      );
      const failed = results.filter((result) => result.status === "rejected");

      if (failed.length > 0) {
        console.log(failed.map((result) => result.reason));
        toast.error(
          failed[0].reason?.response?.data?.message ||
            "Some departments could not be added!"
        );
      } else {
        toast.success("Job departments added!");
      }
      await onChanged();
    } finally {
      setAddingDefaults(false);
    }
  };

  const handleDelete = async (type) => {
    const result = await Swal.fire({
      title: `Delete "${type.name}"?`,
      text: "It will also be removed from every subscription that has it.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#3085d6",
      cancelButtonColor: "#d33",
      confirmButtonText: "Yes, delete it!",
    });
    if (!result.isConfirmed) return;

    try {
      await axios.delete(`${TYPES_URL}/${type._id}`);
      if (editingId === type._id) resetForm();
      toast.success("Type deleted!");
      await onChanged();
    } catch (error) {
      console.log(error);
      toast.error(
        error?.response?.data?.message || "Could not delete the type!"
      );
    }
  };

  return (
    <div className="flex flex-col w-[21rem] sm:w-[38rem] max-h-full bg-white shadow-md rounded-md">
      <div className="flex items-center justify-between py-4 px-3 sm:px-4 border-b border-gray-300">
        <h1 className="text-xl font-semibold">Manage Subscription Types</h1>
        <span onClick={onClose}>
          <IoClose className="h-6 w-6 cursor-pointer" />
        </span>
      </div>

      <div className="py-4 px-3 sm:px-4 overflow-y-auto">
        <form
          onSubmit={handleSave}
          className="w-full border rounded-md py-3 px-2"
        >
          <div className="flex flex-wrap gap-3 w-full items-center justify-center">
            {COLORS.map((option) => (
              <button
                type="button"
                key={option}
                title={option}
                aria-label={`Colour ${option}`}
                onClick={() => setColor(option)}
                className={`h-6 rounded-md hover:rounded-2xl transition-all duration-500 cursor-pointer hover:shadow-md ${
                  color === option ? "w-[3rem] rounded-2xl" : "w-6"
                }`}
                style={{ background: option }}
              />
            ))}
          </div>

          <div className="flex gap-1 w-full h-[3rem] p-1 border rounded-md mt-4">
            <input
              type="text"
              placeholder="Type name, e.g. Bookkeeping"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full h-full border-none outline-none bg-transparent px-3"
            />
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="px-3 rounded-md border border-gray-300 text-[15px] text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
            )}
            <button
              className={`${style.button1} text-[15px] ${
                !name.trim() && "cursor-no-drop"
              } `}
              disabled={!name.trim() || saving}
              type="submit"
              style={{ padding: ".4rem 1rem" }}
            >
              {saving ? (
                <TbLoader2 className="h-5 w-5 animate-spin text-white" />
              ) : (
                <span>{editingId ? "Update" : "Add"}</span>
              )}
            </button>
          </div>
        </form>

        {types.length > 0 ? (
          <ul className="mt-4 border rounded-md divide-y divide-gray-200 list-none p-0">
            {types.map((type) => {
              const typeColor = type.color || DEFAULT_TYPE_COLOR;

              return (
                <li
                  key={type._id}
                  className={`flex items-center justify-between gap-3 px-3 py-2 m-0 ${
                    editingId === type._id ? "bg-orange-50" : ""
                  }`}
                >
                  <span
                    className="rounded-md px-2 py-[2px] text-[13px] font-medium"
                    style={{
                      background: typeColor,
                      color: getReadableTextColor(typeColor),
                    }}
                  >
                    {type.name}
                  </span>
                  <span className="flex items-center gap-3 shrink-0">
                    <button
                      type="button"
                      title="Edit type"
                      aria-label={`Edit ${type.name}`}
                      onClick={() => {
                        setEditingId(type._id);
                        setName(type.name);
                        setColor(typeColor);
                      }}
                    >
                      <MdOutlineModeEditOutline className="h-5 w-5 text-sky-600 hover:text-sky-700" />
                    </button>
                    <button
                      type="button"
                      title="Delete type"
                      aria-label={`Delete ${type.name}`}
                      onClick={() => handleDelete(type)}
                    >
                      <AiTwotoneDelete className="h-5 w-5 text-red-500 hover:text-red-600" />
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-4 text-sm text-gray-500">
            No subscription types yet. Add one above, or start from the job
            departments.
          </p>
        )}

        {missingDepartments.length > 0 && (
          <div className="mt-4 flex items-center justify-between gap-3 rounded-md border border-dashed border-gray-300 px-3 py-2">
            <p className="text-sm text-gray-600">
              Add the job departments that are not here yet:{" "}
              <span className="text-gray-900">
                {missingDepartments.join(", ")}
              </span>
            </p>
            <button
              type="button"
              disabled={addingDefaults}
              onClick={handleAddDepartments}
              className="shrink-0 flex items-center gap-2 h-[2.2rem] px-3 rounded-md border border-gray-300 bg-white text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {addingDefaults && <TbLoader2 className="h-4 w-4 animate-spin" />}
              Add departments
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
