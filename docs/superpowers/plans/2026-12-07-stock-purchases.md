# Stock purchases, partner money and owner safety: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Supplier bills that add stock (now or on arrival) with part-payments, investments that land in accounts, profit payouts and a split statement, plus super admin invites and an emergency freeze.

**Architecture:** Pure money maths lives in `src/lib/inventory.ts` (unit-tested). Server actions in `src/app/admin/purchase-actions.ts` (new) and the existing `finance-actions.ts` / `ops-actions.ts` / `actions.ts` do every money change inside one `db.$transaction` with guarded `updateMany` balance checks, the pattern the ledger already uses. UI follows the existing admin cards and `useActionState` forms.

**Tech Stack:** Next.js 15 App Router server actions, Prisma 6 on Postgres, Vitest, Tailwind v4.

**Spec:** `docs/superpowers/specs/2026-12-07-stock-purchases-design.md`

## Global Constraints
- Schema changes are additive only (`prisma db push` runs on every deploy).
- Amounts are whole rupees (`Int`); use the existing `amt()` limit of 100,000,000.
- Owner-only: purchases need `ledger`, payouts and splits need `partners`, team needs `team`.
- Copy: plain sentence case, no arrows or `·`, beginner-friendly English.
- New tables go into `src/app/admin/backup/route.ts` and `scripts/restore.ts` ORDER (parents first).
- Every money save/delete calls `audit()`. Every money **delete** also emails all active super admins (`templates.moneyDeleted`).
- Phone-friendly layouts (2-column grids collapse, buttons ≥ 36px, inputs use `field`).

## Review Focus
1. Two saves at once on the same account: the balance must never go below 0. Covered by guarded `updateMany({ where: { balance: { gte } } })` inside transactions (Task 2, Task 4).
2. Receiving a bill twice (double click or two tabs): stock must only be added once. Guard with `updateMany({ where: { id, status: "ORDERED" } })` as the first write (Task 2).
3. Deleting a received bill after some suits sold: refused, nothing changes (Task 2 test `canUndoReceived`).
4. Payment bigger than what's owed, or a bill edited below what's paid: refused (Task 1 tests on `owedOn`).
5. A frozen owner with a live session: signed out on the next request (sessions deleted + tokenVersion bump), and can't sign in until reset (Task 6).

---

### Task 1: Money maths

**Files:**
- Create: `src/lib/inventory.ts`
- Test: `tests/inventory.test.ts`

**Interfaces — Produces:**
- `weightedCost(oldStock: number, oldCost: number, qty: number, unitCost: number): number`: rounds; if `oldStock + qty <= 0` returns `unitCost`; negative old stock counts as 0.
- `billTotal(lines: { quantity: number; unitCost: number }[]): number`
- `owedOn(total: number, payments: { amount: number }[]): number`
- `canUndoReceived(items: { receivedQty: number; stock: number }[]): boolean`: every stock ≥ receivedQty.
- `partnerBalances(partners: { id: string; capital: number; share: number; paid: number }[], profit: number): Record<string, { profitShare: number; owed: number; balance: number }>`: profitShare = round(profit×share/100), owed = profitShare − paid, balance = capital + owed.
- `splitStatement(o: { cash: number; stockValue: number; supplierOwed: number; balances: Record<string, number>; shares: Record<string, number> }): { netWorth: number; difference: number; final: Record<string, number> }`: netWorth = cash + stockValue − supplierOwed; difference = netWorth − Σbalances; final = balance + round(difference×share/100), with the rounding remainder added to the largest share so Σfinal = netWorth.

- [ ] Step 1: Write tests: `weightedCost(5, 2000, 5, 2400) === 2200`; `weightedCost(0, 0, 10, 1500) === 1500`; `weightedCost(-2, 1000, 4, 1600) === 1600`; `owedOn(10000, [{amount:4000},{amount:1000}]) === 5000`; `canUndoReceived([{receivedQty:5, stock:4}]) === false`; `partnerBalances` with capital 100000/50000, shares 66.67/33.33, profit 30000, paid 5000/0; `splitStatement` where Σfinal equals netWorth exactly with a non-zero difference.
- [ ] Step 2: Run `npx vitest run tests/inventory.test.ts`. Expected: FAIL (module missing).
- [ ] Step 3: Implement the functions.
- [ ] Step 4: Run again. Expected: PASS.

### Task 2: Database and purchase actions

**Files:**
- Modify: `prisma/schema.prisma`: add `Supplier`, `Purchase`, `PurchaseItem`, `SupplierPayment`, `ProfitPayout`; `Investment.accountId String?` (+ relation to Account, onDelete SetNull); `Partner.leftAt DateTime?`, `Partner.userId String? @unique`; `User.frozenAt DateTime?`, `User.frozenById String?`, `User.invitedAt DateTime?`. Relations: Purchase → Supplier (Restrict), PurchaseItem → Purchase (Cascade), PurchaseItem.productId → Product (SetNull), SupplierPayment → Purchase (Cascade), SupplierPayment.accountId/partnerId (SetNull), SupplierPayment.investmentId String? @unique, ProfitPayout → Partner (Cascade), ProfitPayout.accountId (SetNull).
- Create: `src/app/admin/purchase-actions.ts`
- Modify: `src/lib/email.ts`: add `templates.moneyDeleted({ who, what, amount, when })`.
- Create: `src/lib/money-alert.ts`: `alertMoneyDeleted(actor: { name: string }, what: string, amount: number): Promise<void>`, sends to all active super admins via `sendEmailLater`.
- Modify: `src/app/admin/backup/route.ts`, `scripts/restore.ts` (ORDER after partners/investments: suppliers, purchases, purchaseItems, supplierPayments, profitPayouts).

**Interfaces — Produces** (all `"use server"`, return `FinState`):
- `savePurchase(_, f)`: fields `id?`, `supplier` (name), `date`, `notes`, `lines` (JSON `[{ productId?, name?, categoryId?, price?, quantity, unitCost }]`, 1–50 lines, quantity 1–10000, unitCost 0–10,000,000), `arrived` ("on"), `paidNow`, `payFrom` (`acc:<id>` | `partner:<id>` | ""). With `id`: allowed only while ORDERED; replaces the lines; total can't drop below paid; new-design products dropped from the bill are deleted if they have no order items.
- `receivePurchase(_, f)`: `id`, `received_<itemId>` (0..ordered).
- `addSupplierPayment(_, f)`: `purchaseId`, `amount` (1..owed), `date`, `notes`, `payFrom`.
- `deleteSupplierPayment(id: string): Promise<FinState>`
- `deletePurchase(id: string): Promise<FinState>`
- Shared internal: `payInTx(tx, { purchaseId, amount, payFrom, date, notes, supplierName })` creates the SupplierPayment and either decrements the account (guarded) or creates the partner Investment (source "Paid supplier") and links `investmentId`.
- New design products: `active: false`, `stock: 0`, `costPrice: unitCost`, `sizes: ""`, unique slug from `slugify(name)` with `-2`, `-3`… suffix.

- [ ] Step 1: Edit the schema; run `npx prisma db push` against the local test database; then `npx prisma generate`.
- [ ] Step 2: Write `tests/restore.test.ts` case: `keepKnownColumns([{ supplierId: "s", total: 5, junk: 1 }], "Purchase")` keeps only known keys.
- [ ] Step 3: Implement the actions, templates, alert helper, backup and restore lists.
- [ ] Step 4: `npx tsc --noEmit` and `npx vitest run`. Expected: clean, all pass.

### Task 3: Purchases pages

**Files:**
- Create: `src/app/admin/(panel)/purchases/page.tsx`: summary cards (Waiting to arrive, Owed to suppliers, Stock on hand at cost); filters `?show=ordered|owed`; list; Suppliers table (bought, paid, owed, phone); Needs photos list (`products where active=false and purchaseItems.some isNew`); "New purchase" form.
- Create: `src/app/admin/(panel)/purchases/[id]/page.tsx`: lines, status, payments with delete, Add payment form, Mark as received form (when ORDERED), Edit (when ORDERED), Delete.
- Create: `src/components/admin/purchase-forms.tsx`: `PurchaseForm({ products, categories, accounts, partners, suppliers, currency, initial? })`, `ReceiveForm`, `PaymentForm`, `PaymentDelete`, `PurchaseDelete`.
- Modify: `src/components/admin/sidebar.tsx`: add Purchases (icon `PackagePlus`, perm `ledger`) between Ledger and Partners.
- Modify: `src/lib/finance.ts`: remove "Inventory" from `EXPENSE_CATEGORIES`; the ledger filter still lists categories found in data. `ExpenseForm` hint: "Buying suits? Use Purchases instead."

- [ ] Step 1: Build pages and components.
- [ ] Step 2: `npx tsc --noEmit`. Expected: clean.

### Task 4: Partners: accounts, payouts, split

**Files:**
- Modify: `src/app/admin/finance-actions.ts`: `addInvestment` takes `accountId` (increment, or guarded decrement for withdrawals); `deleteInvestment` reverses (refused if the balance can't cover it, or if linked to a supplier payment); new `addPayout`, `deletePayout`, `settlePartner` (fields `partnerId`, `accountId`, `stock` JSON `[{productId, quantity}]`); `deletePartner` refused while they have any investments or payouts; deletions call `alertMoneyDeleted`; `deleteExpense` too.
- Modify: `src/app/admin/(panel)/partners/page.tsx` and `src/components/admin/partner-forms.tsx`: account select on capital form; per-partner put in / share / profit share / paid / still owed; payout form; payouts in history; Left badge; link to Split statement; "Stock on hand (at cost)" card. Partners with `leftAt` are excluded from `profitShares`.
- Create: `src/app/admin/(panel)/partners/split/page.tsx`: printable statement from `splitStatement`, plus `SettleForm` per active partner.
- Settlement in one transaction: stock lines decrement product stock (guarded `gte`), valued at costPrice; cash part = final − stock value (must be ≥ 0, account must cover it); records a ProfitPayout for the owed part and a negative Investment for the rest, sets `leftAt`.

- [ ] Step 1: Write `partnerBalances`/`splitStatement` usage on the page; build actions and UI.
- [ ] Step 2: `npx tsc --noEmit` and `npx vitest run`. Expected: clean, all pass.

### Task 5: Super admin invites

**Files:**
- Modify: `src/lib/permissions.ts`: `assignableRoles("SUPERADMIN")` returns `["SUPERADMIN", "ADMIN", "EMPLOYEE"]`; `canManage` unchanged.
- Modify: `src/app/admin/ops-actions.ts` `createStaff`: role SUPERADMIN ignores the password, stores a random bcrypt hash, `invitedAt: now`, `resetHash` for a 7-day token, emails `templates.ownerInvite(url, inviterName)`; optional `partnerId` links `Partner.userId`. New `cancelInvite(id)`: only by the inviter (`createdById`) while `invitedAt` is set; deletes the user.
- Modify: `src/app/admin/actions.ts` `resetAdminPassword`: clears `invitedAt`, `frozenAt`, `frozenById`; if it was frozen, email all super admins `templates.ownerUnfrozen`.
- Modify: `src/lib/permissions.ts` test file `tests/permissions.test.ts`: SUPERADMIN can assign SUPERADMIN; ADMIN can't.
- Modify: team page and `team-manager.tsx`: warning text under the role select when Super admin is picked, password field hidden for it, partner select, "Invite sent" badge with Cancel invite for the inviter.

- [ ] Step 1: Write the permission tests; run; expect FAIL.
- [ ] Step 2: Implement; run; expect PASS.

### Task 6: Emergency freeze

**Files:**
- Modify: `src/app/admin/ops-actions.ts`: `freezeOwner(id: string): Promise<OpState>`: actor SUPERADMIN, target SUPERADMIN, not self, not invited; sets `frozenAt`, `frozenById`, bumps tokenVersion, deletes sessions and AdminCodes; emails all super admins `templates.ownerFrozen({ who, by, when })`; audit `team.freeze`.
- Modify: `src/app/admin/actions.ts`: `login` and `verifyAdminCode` refuse frozen users with "This account was frozen for safety. Use Forgot password to unlock it."
- Modify: `team-manager.tsx`: "Emergency freeze" button on other super admins, Frozen badge.

- [ ] Step 1: Implement.
- [ ] Step 2: `npx tsc --noEmit`, `npx vitest run`.

### Task 7: End-to-end check on the private copy
- [ ] Build against the local database; walk through: new bill (arrived, part-paid from account), new bill ordered then received short, partner-paid payment, delete guards, investment into account, payout, split statement totals, settle a partner, invite super admin (email link), cancel invite, freeze and unfreeze via reset; check phone layouts.
- [ ] Download a backup and restore it into an empty database; the new tables come across.
