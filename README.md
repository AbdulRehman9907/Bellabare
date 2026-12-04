# Bellabare

Online store for intimates, nightwear, loungewear and everyday basics, with a full admin panel.
Features and security rules are modelled on the Aura Store project, rebuilt for Next.js.

**Stack:** Next.js 15 (App Router, server actions) · TypeScript · Tailwind CSS v4 · Prisma + Postgres (Neon) · Vercel Blob · Zod · Vitest

## Getting started

```bash
npm install
cp .env.example .env      # then set DATABASE_URL(_UNPOOLED), AUTH_SECRET, ADMIN_EMAIL and ADMIN_PASSWORD
npm run setup             # creates the tables and loads sample data
npm run dev               # http://localhost:3000
```

- Store: http://localhost:3000
- Admin: http://localhost:3000/admin — sign in with `ADMIN_EMAIL` / `ADMIN_PASSWORD` from `.env` (a **super admin**).
- With no email provider configured, emails (sign-up codes, reset links, order updates) are printed in the dev server console.

Other commands: `npm test` (unit tests), `npm run build`, `npm run db:seed` (loads sample data, only into an empty database).

## Deploying to Vercel

1. Import the GitHub repo in Vercel (framework: Next.js, defaults are fine).
2. In the project's **Storage** tab, add **Neon** (Postgres) and **Blob**. They fill in `DATABASE_URL`, `DATABASE_URL_UNPOOLED` and `BLOB_READ_WRITE_TOKEN`.
3. Under **Settings → Environment Variables**, add `AUTH_SECRET`, `SITE_URL` (your live address), `ADMIN_EMAIL`, `ADMIN_PASSWORD` and any email provider keys.
4. Redeploy. Vercel runs `npm run vercel-build`, which creates or updates the tables (`prisma db push`, which refuses changes that would lose data) and, only on an empty database, loads the sample catalogue and the first super admin from `ADMIN_EMAIL` / `ADMIN_PASSWORD`.
5. Uploaded product photos go to Blob; locally, without a Blob token, they're saved to `./storage/uploads`.

## Storefront

- Home page driven by the admin “Homepage” editor: promo bar with copyable code, hero, deal of the day with countdown, banners, trust strip, real reviews
- Shop with category, size and sale filters, search, sorting (newest, bestsellers, top rated, price)
- Live search (Ctrl K), quick view, wishlist drawer, mobile bottom nav, sticky add-to-bag on phones, gallery zoom, toasts
- Product pages with reviews (star breakdown, “Verified buyer” badge), size guide, delivery info, structured data for Google
- Checkout: cash on delivery, discount codes, saved details for signed-in customers
- Customer accounts: sign-up with 6-digit email code, sign-in, forgot/reset password, profile & saved address, order history
- Order tracking (`/track`) with order number + email or phone (progress only); signed tracking links in emails show everything
- Support form with FAQ, policy pages (delivery, returns, privacy, terms)

## Admin panel

| Area | What it does |
| --- | --- |
| Dashboard | 14-day revenue chart, orders by status, low stock, top sellers; net profit for super admins |
| Orders | Status updates (with customer emails), courier & tracking, mark paid, print, manual orders for phone/WhatsApp sales |
| Customers | Lifetime value, order history panel, block/unblock accounts, newsletter list |
| Support | Inbox with statuses and internal notes |
| Products / Categories | Image upload, sizes, colours, sale & cost prices, inline stock, featured/visible toggles |
| Reviews | Hide, show or delete reviews (ratings recalculate) |
| Homepage | Edit promo bar, hero, deal of the day, banners, trust strip |
| Coupons | Percentage / fixed / free delivery, min order, max discount, dates, per-customer and total limits |
| Ledger | Expenses by category, payment accounts (cash/bank/wallet), transfers, profit & margin |
| Partners | Capital per partner, profit split by capital, equally, or custom % |
| Team | Add/edit/deactivate staff |
| Audit log | Every admin change: who, what, when |

### Roles

| | Employee | Admin | Super admin |
| --- | :-: | :-: | :-: |
| Orders, products, coupons, homepage, reviews, support | ✓ | ✓ | ✓ |
| Change prices of existing products, deal of the day, codes over 20% or Rs. 1,000 off, manual orders over 20% off | | ✓ | ✓ |
| Delete products/orders, categories, customers, team (employees), settings, audit log | | ✓ | ✓ |
| Ledger, partners, profit & cost figures, manage admins, download a backup | | | ✓ |

Super admins can't be created or edited from the panel, and nobody can raise their own role. Full matrix: Admin → *Roles & permissions*.

## Security

- **Sessions:** signed HTTP-only cookies (staff 12h, customers 30d), each with its own row in the database. Signing out deletes the row, so a copied cookie stops working. Every request re-checks the database, so deactivating someone or changing their role/password signs them out immediately.
- **Server actions:** every admin action re-checks the role on the server and writes to the audit log. Next.js also rejects cross-site action calls.
- **Staff sign-in codes:** on a browser that hasn't signed in before (or after 30 days, or after a password change), staff also enter a 6-digit code emailed to them. The person, and the owner when it's someone else, get an email when a new device signs in. If email ever stops working, set `ADMIN_EMAIL_CODE=off` in Vercel to sign in with the password alone, then remove it.
- **Backups:** the owner can download all store data from Settings. Passwords and codes are left out, and every owner gets an email when a backup is taken.
- **Passwords:** bcrypt (cost 12). Customers: 8+ characters with upper, lower, number and symbol; staff: 12+. Easy ones such as "P@ssw0rd1" are refused.
- **Codes & reset links:** one-time codes and reset tokens are stored hashed and work once. Codes expire in 10 minutes with 5 attempts; links expire in 30 minutes.
- **Sign-up** is kept apart from real accounts and tied to the browser that started it (`PendingSignup`), so nobody can set the password on someone else's sign-up.
- **Account privacy:** sign-up, sign-in and forgot-password never reveal whether an email is registered, and response times are equalised. Someone who already has an account gets an email saying so instead of a code.
- **Rate limits** are counted in the database: per connection, per account and per email address, with daily caps on emails. A device that has signed in before has its own count, so a stranger can't lock the owner out.
- **Checkout integrity:** prices, deals, discounts and delivery are recalculated on the server. Stock and coupon usage are taken atomically, so the last item can't be sold twice. Cost prices never reach the browser. Up to 30 pieces per order and 5 unconfirmed orders per person.
- **Coupon abuse:** per-customer limits match by account, email and phone; cancelling an order returns the use.
- **Guest tracking:** needs the order number plus the email or phone used, and shows progress only, with the name and phone masked. Items and address need the signed link from the order email, or signing in. The "not found" message is identical either way, so order numbers can't be probed.
- **Emails:** names and messages typed by strangers lose their links before they reach anyone's inbox.
- **Uploads:** checked by the file's actual bytes (JPG/PNG/WebP/GIF/AVIF only — never SVG), 5 MB max, stored under random names.
- **Headers:** Content-Security-Policy, X-Frame-Options DENY, nosniff, strict referrer, permissions policy, HSTS in production. Admin and account pages are `no-store` and `noindex`.
- **Input validation:** Zod schemas on every public input, and Pakistani mobile numbers are validated.

## Production checklist

1. Set a random `AUTH_SECRET` (32+ chars) — the app refuses to start in production without it:
   `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
2. Set `SITE_URL` to your domain (used in email links).
3. Configure one email provider: `BREVO_API_KEY`, `RESEND_API_KEY`, or `SMTP_*` (tried in that order, like Aura).
4. Change the seeded admin password from **Settings** after the first sign-in.
