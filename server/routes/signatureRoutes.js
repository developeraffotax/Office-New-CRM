import express from "express";
import { requiredSignIn } from "../middlewares/authMiddleware.js";
import { requireSignatureAdmin } from "../utils/signatureAccess.js";
import {
  assignSignatureUsers,
  createSignature,
  getSignature,
  listSignatures,
  removeSignature,
  setDefaultSignature,
  updateSignature,
} from "../controllers/signatureController.js";

const router = express.Router();

// Reading: any signed-in user, limited in the controller to the signatures assigned to them
router.get("/", requiredSignIn, listSignatures);
router.get("/:id", requiredSignIn, getSignature);

// Changing: admins only
router.post("/", requiredSignIn, requireSignatureAdmin, createSignature);
router.put("/:id/assign", requiredSignIn, requireSignatureAdmin, assignSignatureUsers);
router.put("/:id", requiredSignIn, requireSignatureAdmin, updateSignature);
router.delete("/:id", requiredSignIn, requireSignatureAdmin, removeSignature);

// Special Actions
router.post("/:id/set-default", requiredSignIn, requireSignatureAdmin, setDefaultSignature);

export default router;
