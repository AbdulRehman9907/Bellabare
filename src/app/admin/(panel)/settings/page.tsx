import { getOrderAlertEmail } from "@/lib/order-alert";
import { requirePage } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { PageHeader } from "@/components/admin/ui";
import { EmailForm, PasswordForm, StoreSettingsForm } from "@/components/admin/settings-forms";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const me = await requirePage("settings");
  const [settings, alertEmail] = await Promise.all([getSettings(), getOrderAlertEmail()]);
  return (
    <>
      <PageHeader title="Settings" description="Store details, delivery, and your sign-in email and password. Team members are managed under Team." />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <StoreSettingsForm settings={settings} alertEmail={alertEmail} />
        </div>
        <div className="space-y-4">
          <EmailForm current={me.email} />
          <PasswordForm />
        </div>
      </div>
    </>
  );
}
