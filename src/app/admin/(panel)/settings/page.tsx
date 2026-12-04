import { getEmailSettings } from "@/lib/notify";
import { requirePage } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { getSettings } from "@/lib/settings";
import { PageHeader } from "@/components/admin/ui";
import { EmailForm, PasswordForm, StoreSettingsForm } from "@/components/admin/settings-forms";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const me = await requirePage("settings");
  const [settings, emails] = await Promise.all([getSettings(), getEmailSettings()]);
  return (
    <>
      <PageHeader title="Settings" description="Store details, delivery, and your sign-in email and password. Team members are managed under Team." />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <StoreSettingsForm settings={settings} emails={emails} />
        </div>
        <div className="space-y-4">
          <EmailForm current={me.email} />
          <PasswordForm />
          {can(me.role, "backup") && (
            <form method="post" action="/admin/backup" className="rounded-lg border border-line bg-white">
              <h2 className="border-b border-line px-5 py-4 text-sm font-medium">Backup</h2>
              <div className="space-y-3 p-5 text-sm">
                <p className="text-muted">Download a copy of all orders, customers, products and settings as one file. Keep it somewhere safe, like Google Drive. Passwords aren&apos;t included.</p>
                <p className="text-xs text-muted">Every owner gets an email when a backup is downloaded.</p>
                <button className="btn-light h-10 w-full">Download backup</button>
              </div>
            </form>
          )}
        </div>
      </div>
    </>
  );
}
