# Stock purchases, investments into accounts, and profit payouts

## Why
The owner is moving Bellabare to unstitched suits and has investors. They need to see money come in from an investor, get spent on a supplier bill, turn into stock in the store, and finally come back to each investor as their share of profit. Today the admin tracks partners' capital and accounts separately, and stock purchases can only be logged as expenses, which adds no stock and makes profit look too low.

## Goals
- Record a supplier bill once: many suits, existing or brand new designs, with quantity and cost per suit.
- Saving it adds stock, creates new designs, keeps cost prices right, and takes the money from the account (or from a partner directly).
- An investment goes into an account, so balances are true.
- Record profit paid to each partner, and show what's still owed.

- Track suppliers: what each bill cost, what's been paid, and what's still owed, including part-payments.
- Bills for suits that arrive later: stock is added only when the parcel is marked as received.

- If the partners decide to split up, one page shows what each partner is owed today, and settling them is quick.
- A super admin can add another super admin (a partner) from the panel. Once that partner has set up the account, nobody but that partner can change, restrict or delete it.

## Non-goals
- Automatic monthly profit distribution.
- Supplier refunds for orders that never arrive (log those by hand as an expense or a deposit).

## Anti-goals (would make it a failure even if it works)
- Profit counting the cost of a suit twice (once on purchase, once on sale).
- A purchase that can be undone in a way that leaves stock or balances wrong.
- New designs going live to customers before they have photos.

## Approaches considered
1. **One "Stock purchase" screen** (picked by the owner): one form per supplier bill, lines for existing or new products, paid from an account or by a partner.
2. A "Restock" button per product: one entry per design, new designs created separately first. Clumsy for multi-design bills.
3. An "adds stock" tick box on expenses: smallest change, but mixes stock with running costs, can't create designs, confuses profit.

## Design

### Data (all additive, safe for `prisma db push`)
- `Supplier`: id, name (unique), phone, notes, createdAt.
- `Purchase`: id, supplierId, date, notes, total, status (`ORDERED` | `RECEIVED`), receivedAt?, createdBy, createdAt.
- `PurchaseItem`: id, purchaseId, productId, name, quantity, receivedQty, unitCost, isNew.
- `SupplierPayment`: id, purchaseId, amount, accountId?, partnerId?, investmentId?, date, notes, createdAt. Exactly one of account or partner, or neither for cash already outside the books.
- `Investment.accountId?`: the account the money went into.
- `ProfitPayout`: id, partnerId, amount, accountId?, date, notes, createdAt.
- New tables are added to the backup download and the restore tool.

### Suppliers
- Picked or typed in the purchase form. Typing a new name creates the supplier.
- A Suppliers section on the Purchases page lists each supplier with total bought, total paid and **still owed**, and their phone number.

### Purchases page (Admin > Money > Purchases, owner only, like Ledger)
- **Form:**
  - supplier, date, notes
  - lines: either *existing product* (pick) or *new design* (name, category, selling price), plus quantity and cost per suit, with a running total
  - **"Suits already arrived"** tick box (on by default)
  - **"Paid now"**: amount (blank = 0, up to the total), and paid from an account or by a partner directly
- **On save, in one transaction:**
  - New design: product created **switched off**, stock 0, costPrice = unitCost, the given price and category, "No sizes", a unique slug, no photos. It appears in "Needs photos" straight away, so photos can be ready before the parcel arrives.
  - If "already arrived": the purchase is received at once (below). Otherwise it's saved as **Ordered** and no stock changes.
  - Any "paid now" amount is recorded as a supplier payment (below).
- **Receiving** (on save, or with a "Mark as received" button later):
  - The form shows each line's ordered quantity, editable to what actually arrived (0 up to ordered).
  - For each line: stock += received, and costPrice becomes the weighted average `(oldStock×oldCost + received×unitCost) / (oldStock + received)`, rounded.
  - The purchase becomes **Received**. A short delivery doesn't change the bill total; adjust it with a payment note or by editing the bill before receiving.
  - Receiving happens once.
- **Supplier payments:**
  - "Add payment" on any purchase: amount (up to what's owed), date, paid from an account (the balance must cover it) or by a partner.
  - A partner payment also creates an Investment for that partner (source "Paid supplier", notes = supplier name), so it counts as capital they put in.
  - Deleting a payment refunds the account, or removes that capital entry.
- **Editing a bill** is allowed only while it is still Ordered: lines, quantities, costs and supplier. The total can't drop below what's already paid.
- **List:** date, supplier, items, total, paid, owed, status. Filters: Ordered (waiting to arrive), Owed (not fully paid).
- **"Needs photos" list:** products created by purchases that are still switched off, linked to their edit pages.
- **Delete a purchase:**
  - Ordered: always allowed. It removes its payments (refunding accounts and partner entries). New products it created are deleted if they have no orders.
  - Received: allowed only if every product still has at least the received stock. It takes that stock back off and reverses the payments. Cost prices are not rolled back, and products it created stay.
  - Otherwise it's refused with a plain message.

### Investments
- The investment form gains **"Into account"** (optional). The account balance goes up by the amount.
- A withdrawal (negative amount) lowers it, and is refused if the account can't cover it.
- Deleting an investment reverses the balance change, and is refused if that would make the balance negative.
- An investment created by a partner-paid purchase can only be removed by deleting that purchase.

### Profit payouts (Partners page)
- Form: partner, amount, paid from account (optional; balance must cover it), date, notes.
- Each partner row shows: put in, share %, share of profit, paid so far, **still owed** (share − paid; can go negative if overpaid).
- Payouts appear in the history with a delete that refunds the account.
- New summary figure: **Stock on hand (at cost)** = Σ stock × costPrice of all products.

### Profit stays right
- Net profit is unchanged: revenue − cost of suits sold − expenses. Purchases are stock, not expenses.
- "Inventory" is removed from the expense categories for new expenses (old ones still show). The expense form says: buying suits? Use Purchases.

### Splitting the business (Partners > Split statement)
- A printable statement "If we split today":
  - **What the business has:** each account balance, plus stock on hand at cost, minus what's still owed to suppliers = **net worth**.
  - **What each partner is owed:** capital put in (net of withdrawals), plus their share of net profit, minus profit already paid = **their balance**.
  - **Check:** the partners' balances added up are compared with net worth. If they differ (for example, money spent outside the books), the difference is shown in plain words and split by the same shares, so the totals always add up.
- **"Settle a partner":** records the final payment to a partner (from an account), as a capital withdrawal for their capital part plus a profit payout for the rest. Their balance becomes 0, and they're marked **Left** with the date. Partners who have left stay in the history but are no longer in the profit split.
- A **"Stock taken instead of money"** option lets a leaving partner take suits instead of cash: pick products and quantities. They're taken out of stock at cost price and count towards that partner's settlement.

### Adding a super admin (Team page)
- The owner can choose **Super admin** when adding a team member, after a clear warning: *"Once they set up their account, you won't be able to change, restrict or remove it. Only they can."*
- The new super admin gets an **email invite link** and chooses their own password. The person who added them never knows it, so they can't sign in as them.
- **Until the invite is accepted**, the person who sent it can cancel it (for example, a mistyped email). After acceptance the account is locked from everyone else, as all super admin accounts already are.
- A super admin can be linked to a **Partner** record, so the Partners page shows which partner is which login.
- Because every owner sees every money record, **deleting** a money record (investment, payout, purchase, supplier payment, expense) also emails every super admin, like the backup alert, and it's kept in the audit log. Nobody can quietly remove a record.
### Emergency freeze (Team page)
- Any super admin can press **Emergency freeze** on another super admin's account, after a confirm.
- Freezing signs that account out everywhere (all sessions deleted, tokenVersion bumped, pending admin codes deleted) and blocks sign-in with a plain message: "This account was frozen for safety. Use Forgot password to unlock it."
- Both super admins are emailed, and it's written to the audit log.
- **Only the account's owner can unfreeze it**, by completing the admin "Forgot password" reset. That needs their email inbox, so a thief stays out. The reset clears the freeze and both owners are emailed.
- A freeze never changes role, permissions or partner records, so it can't be used to push a partner out; they unfreeze themselves straight away.
- Data: `User.frozenAt?`, `User.frozenById?`.

### Permissions and records
- Purchases need the `ledger` permission. Payouts need `partners`. Both are owner-only today.
- Every save and delete is written to the audit log and refreshes the store's cached data.

## Left to the builder
- Exact layout, mobile-friendly like the other admin pages.
- How the existing-product picker searches (a simple filtered select is fine).
- Tests for the weighted average, receiving, supplier owed amounts, partner owed amounts and the delete guards.
