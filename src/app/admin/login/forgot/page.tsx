import { AdminAuthShell } from "../shell";
import { AdminForgotForm } from "../reset-forms";

export const metadata = { title: "Admin password" };

export default function AdminForgotPage() {
  return <AdminAuthShell title="Forgot your password?" text="Enter your staff email and we'll send a reset link."><AdminForgotForm /></AdminAuthShell>;
}
