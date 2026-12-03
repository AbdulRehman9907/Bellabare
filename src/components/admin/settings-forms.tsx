"use client";

import { askConfirm } from "@/components/admin/confirm";
import { PasswordField } from "@/components/admin/password-field";
import { useActionState, useTransition } from "react";
import { X } from "lucide-react";
import { addAdmin, changeEmail, changePassword, removeAdmin, saveSettings, type FormState } from "@/app/admin/actions";
import type { StoreSettings } from "@/lib/settings";

function Msg({ state }: { state: FormState }) {
  if (!state?.error && !state?.message) return null;
  return state.error ? <p className="text-sm text-wine">{state.error}</p> : <p className="text-sm text-olive">{state.message}</p>;
}

function F({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export function StoreSettingsForm({ settings, emails }: { settings: StoreSettings; emails: { alertEmail: string; reviewRequests: boolean; bagReminders: boolean } }) {
  const [state, action, pending] = useActionState(saveSettings, null);
  return (
    <form action={action} className="rounded-lg border border-line bg-white">
      <h2 className="border-b border-line px-5 py-4 text-sm font-medium">Store</h2>
      <div className="grid gap-4 p-5 sm:grid-cols-2">
        <F label="Store name"><input name="storeName" defaultValue={settings.storeName} className="field" /></F>
        <F label="Currency symbol"><input name="currency" defaultValue={settings.currency} className="field" /></F>
        <F label="Delivery fee"><input name="shippingFee" type="number" min={0} defaultValue={settings.shippingFee} className="field" /></F>
        <F label="Free delivery over"><input name="freeShippingOver" type="number" min={0} defaultValue={settings.freeShippingOver} className="field" /></F>
        <F label="Contact email"><input name="contactEmail" defaultValue={settings.contactEmail} className="field" /></F>
        <F label="Contact phone"><input name="contactPhone" defaultValue={settings.contactPhone} className="field" /></F>
        <F label="Low stock alert at" hint="Products at or below this quantity are flagged.">
          <input name="lowStockThreshold" type="number" min={0} defaultValue={settings.lowStockThreshold} className="field" />
        </F>
        <F label="Send store alerts to" hint="New orders, support messages and low stock. Leave empty to use the super admin sign-in email."><input name="orderAlertEmail" type="email" maxLength={160} defaultValue={emails.alertEmail} className="field" /></F>
        <F label="Business address"><input name="businessAddress" defaultValue={settings.businessAddress} className="field" /></F>
        <F label="Return window (days)"><input name="returnDays" type="number" min={0} defaultValue={settings.returnDays} className="field" /></F>
        <F label="Delivery time"><input name="deliveryTime" defaultValue={settings.deliveryTime} className="field" /></F>
        <fieldset className="space-y-2 sm:col-span-2">
          <legend className="mb-1.5 text-xs font-medium">Automatic customer emails</legend>
          <input type="hidden" name="emailToggles" value="1" />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="emailReviewRequests" defaultChecked={emails.reviewRequests} className="accent-ink" /> Ask for a review 3 days after delivery</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="emailBagReminders" defaultChecked={emails.bagReminders} className="accent-ink" /> Remind signed-in customers about a bag they left</label>
        </fieldset>
      </div>
      <div className="flex items-center justify-end gap-4 border-t border-line px-5 py-4">
        <Msg state={state} />
        <button disabled={pending} className="btn-dark h-10">{pending ? "Saving…" : "Save settings"}</button>
      </div>
    </form>
  );
}

export function EmailForm({ current }: { current: string }) {
  const [state, action, busy] = useActionState(changeEmail, null);
  const pending = state?.pending;
  return (
    <form key={pending ?? "start"} action={action} className="rounded-lg border border-line bg-white">
      <h2 className="border-b border-line px-5 py-4 text-sm font-medium">Change sign-in email</h2>
      <div className="space-y-4 p-5">
        {pending ? (
          <>
            <input type="hidden" name="email" value={pending} />
            <p className="break-words text-sm text-muted">We sent a code to <strong className="text-ink">{pending}</strong>. Your email changes once you enter it.</p>
            <F label="6-digit code"><input name="code" required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} className="field" autoFocus /></F>
            <Msg state={state} />
            <button name="step" value="verify" disabled={busy} className="btn-dark h-10 w-full">{busy ? "Checking…" : "Confirm new email"}</button>
            <button name="step" value="cancel" formNoValidate disabled={busy} className="w-full text-sm text-muted link-underline">Cancel</button>
          </>
        ) : (
          <>
            <p className="break-words text-sm text-muted">Current email: <span className="text-ink">{current}</span></p>
            <F label="New email"><input name="email" type="email" required autoComplete="off" className="field" /></F>
            <F label="Current password"><PasswordField name="current" required autoComplete="current-password" /></F>
            <Msg state={state} />
            <button name="step" value="send" disabled={busy} className="btn-dark h-10 w-full">{busy ? "Sending…" : "Send code"}</button>
          </>
        )}
      </div>
    </form>
  );
}

export function PasswordForm() {
  const [state, action, pending] = useActionState(changePassword, null);
  return (
    <form action={action} className="rounded-lg border border-line bg-white">
      <h2 className="border-b border-line px-5 py-4 text-sm font-medium">Change password</h2>
      <div className="space-y-4 p-5">
        <F label="Current password"><PasswordField name="current" required autoComplete="current-password" /></F>
        <F label="New password" hint="8+ chars with upper, lower, number and symbol."><PasswordField name="next" required autoComplete="new-password" /></F>
        <Msg state={state} />
        <button disabled={pending} className="btn-dark h-10 w-full">Update password</button>
      </div>
    </form>
  );
}

export function AdminsForm({ admins, currentId }: { admins: { id: string; name: string; email: string }[]; currentId: string }) {
  const [state, action, pending] = useActionState(addAdmin, null);
  const [busy, start] = useTransition();
  return (
    <div className="rounded-lg border border-line bg-white">
      <h2 className="border-b border-line px-5 py-4 text-sm font-medium">Admin users</h2>
      <ul className="divide-y divide-line">
        {admins.map((a) => (
          <li key={a.id} className="flex items-center gap-3 px-5 py-3 text-sm">
            <div className="min-w-0 flex-1">
              <p className="font-medium">{a.name} {a.id === currentId && <span className="text-xs font-normal text-muted">(you)</span>}</p>
              <p className="truncate text-xs text-muted">{a.email}</p>
            </div>
            {a.id !== currentId && (
              <button
                disabled={busy}
                title="Remove access"
                onClick={async () => (await askConfirm(`Remove ${a.name}'s admin access?`, "Remove")) && start(() => removeAdmin(a.id))}
                className="p-1 text-muted hover:text-wine"
              >
                <X size={15} />
              </button>
            )}
          </li>
        ))}
      </ul>
      <form action={action} className="space-y-3 border-t border-line p-5">
        <p className="text-xs font-medium">Add an admin</p>
        <input name="name" placeholder="Name" required className="field h-9" />
        <input name="email" type="email" placeholder="Email" required className="field h-9" />
        <input name="password" type="password" placeholder="Temporary password" required autoComplete="new-password" className="field h-9" />
        <Msg state={state} />
        <button disabled={pending} className="btn-light h-9 w-full">Add admin</button>
      </form>
    </div>
  );
}
