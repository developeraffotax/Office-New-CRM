// emailModule/utils/automationAccess.js
import userModel from "../../models/userModel.js";

// Read from the database on purpose: the role inside the JWT is as old as the login
// (tokens live 180 days), so a permission granted or removed since then would be missed.
export async function getAutomationAccess(req) {
  const user = await userModel
    .findById(req.user?.user?._id)
    .select("role isActive")
    .populate("role", "name access")
    .lean();

  if (!user || user.isActive === false) return { isAdmin: false, canUse: false };

  const role = user.role;
  const isAdmin = role?.name?.toLowerCase() === "admin";
  const inbox = (role?.access || []).find((a) => a.permission?.toLowerCase() === "inbox");
  const hasSubRole = !!inbox?.subRoles?.some((s) => String(s).toLowerCase() === "ai automation");

  // canUse: may set up an automation (same rule the inbox uses to show the control)
  return { isAdmin, canUse: isAdmin || hasSubRole };
}
