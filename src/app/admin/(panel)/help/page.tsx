import { requireStaff } from "@/lib/auth";
import { EMPLOYEE_MAX, PERMISSIONS, ROLE_LABEL } from "@/lib/permissions";
import { Card, PageHeader } from "@/components/admin/ui";
import { Check, Minus } from "lucide-react";

export const metadata = { title: "Roles & permissions" };

const NAMES: Record<string, string> = {
  dashboard: "Dashboard", orders: "View & update orders", "orders.delete": "Delete orders", "orders.refund": "Record refunds", products: "Add & edit products", "products.delete": "Delete products",
  categories: "Categories", coupons: "Coupons", support: "Support inbox", reviews: "Moderate reviews", storefront: "Edit homepage", customers: "Customers",
  team: "Manage team", settings: "Store settings", audit: "Audit log", ledger: "Ledger & accounts", partners: "Partner equity", "finance.view": "Profit & cost figures",
  "products.price": "Change prices of existing products", "storefront.deal": "Deal of the day", backup: "Download a backup",
};

export default async function HelpPage() {
  const me = await requireStaff();
  const roles = [["EMPLOYEE", 1], ["ADMIN", 2], ["SUPERADMIN", 3]] as const;
  return (
    <>
      <PageHeader title="Roles & permissions" description={`You are signed in as ${ROLE_LABEL[me.role]}. Every action is checked on the server and recorded in the audit log.`} />
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-sm">
          <thead className="border-b border-line"><tr><th className="px-5 py-3 text-left text-xs font-medium text-muted">Permission</th>{roles.map(([r]) => <th key={r} className="px-5 py-3 text-center text-xs font-medium text-muted">{ROLE_LABEL[r]}</th>)}</tr></thead>
          <tbody className="divide-y divide-line">
            {Object.entries(PERMISSIONS).map(([k, level]) => (
              <tr key={k}>
                <td className="px-5 py-3">{NAMES[k] ?? k}</td>
                {roles.map(([r, rank]) => <td key={r} className="px-5 py-3 text-center">{rank >= level ? <Check size={15} className="mx-auto text-olive" /> : <Minus size={15} className="mx-auto text-stone" />}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <p className="mt-4 text-xs text-muted">Employees can make discount codes up to {EMPLOYEE_MAX.percent}% off or Rs. {EMPLOYEE_MAX.amount.toLocaleString()} off, and take up to {EMPLOYEE_MAX.percent}% off a manual order. Staff signing in on a new browser also enter a code from their email.</p>
      <p className="mt-2 text-xs text-muted">Super admin accounts can only be created from the server with <code>npm run db:seed</code> (or by a developer) — never from this panel.</p>
    </>
  );
}
