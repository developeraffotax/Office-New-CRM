import mongoose from "mongoose";
import userModel from "../models/userModel.js";

// Who is asking, and whether they manage signatures.
// Read from the database on purpose: the role inside the JWT is as old as the login
// (tokens live 180 days), so a role changed since then would be missed.
export async function getSignatureAccess(req) {
  const id = req.user?.user?._id || req.user?.id;
  if (!id || !mongoose.isValidObjectId(id)) return { userId: null, isAdmin: false };

  const user = await userModel
    .findById(id)
    .select("role isActive")
    .populate("role", "name")
    .lean();

  if (!user || user.isActive === false) return { userId: null, isAdmin: false };

  return {
    userId: String(user._id),
    isAdmin: user.role?.name?.toLowerCase() === "admin",
  };
}

// An admin can use every signature; everyone else only the ones assigned to them.
export function canUseSignature(signature, access) {
  if (!signature || !access?.userId) return false;
  if (access.isAdmin) return true;

  return (signature.assignedUsers || []).some(
    (u) => String(u?._id || u) === access.userId,
  );
}

// Gate for the routes that change signatures
export async function requireSignatureAdmin(req, res, next) {
  try {
    const access = await getSignatureAccess(req);
    if (!access.isAdmin) {
      return res.status(403).json({ error: "Only an admin can manage signatures" });
    }
    next();
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
