import Link from "next/link";
import { AuthShell } from "@/components/store/auth-shell";
import { ForgotForm } from "@/components/store/auth-forms";

export const metadata = { title: "Forgot password" };

export default function ForgotPage() {
  return (
    <AuthShell title="Forgot your password?" subtitle="Enter your email and we'll send you a reset link." footer={<Link href="/account/login" className="link-underline">Back to sign in</Link>}>
      <ForgotForm />
    </AuthShell>
  );
}
