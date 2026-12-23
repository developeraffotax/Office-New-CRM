// mail/automations/EmailAutomationsButton.js
import { useNavigate } from "react-router-dom";
import { FiRepeat } from "react-icons/fi";
import IconButtonWithBadge from "../shared/ui/IconButtonWithBadge";

// Inbox toolbar shortcut to the admin panel. Render it for admins only.
export default function EmailAutomationsButton() {
  const navigate = useNavigate();

  return (
    <IconButtonWithBadge
      icon={FiRepeat}
      title="Email automations (all threads)"
      onClick={() => navigate("/email-automations")}
    />
  );
}
