import "server-only";
import nodemailer from "nodemailer";
import { after } from "next/server";
import { noLinks, removeLinks } from "./input";
import { getSettings } from "./settings";

/**
 * Same delivery chain as Aura: Brevo HTTP API → Resend API → SMTP (nodemailer).
 * With nothing configured (local dev), emails are printed to the server console instead.
 */

type Mail = { to: string; subject: string; html: string; text: string; replyTo?: string };

const FROM_NAME = process.env.EMAIL_FROM_NAME || "Bellabare";
const FROM_ADDR = process.env.EMAIL_FROM || "no-reply@bellabare.com";

/** Replies go to the shop's contact email (Admin > Settings), not to the no-reply sender. */
async function replyAddress(to: string) {
  const email = (process.env.EMAIL_REPLY_TO || (await getSettings().then((s) => s.contactEmail).catch(() => ""))).trim();
  const real = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email !== "hello@bellabare.com"; // the untouched default
  return real && email.toLowerCase() !== to.toLowerCase() ? email : undefined;
}

async function viaBrevo(m: Mail) {
  if (!process.env.BREVO_API_KEY) return false;
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": process.env.BREVO_API_KEY, "content-type": "application/json" },
    body: JSON.stringify({ sender: { name: FROM_NAME, email: FROM_ADDR }, to: [{ email: m.to }], ...(m.replyTo ? { replyTo: { email: m.replyTo } } : {}), subject: m.subject, htmlContent: m.html, textContent: m.text }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    // Brevo's short error code (e.g. "unauthorized") makes setup problems visible in the logs
    const { code = "" } = (await res.json().catch(() => ({}))) as { code?: string };
    throw new Error(`Brevo ${res.status} ${code}`);
  }
  return true;
}

async function viaResend(m: Mail) {
  if (!process.env.RESEND_API_KEY) return false;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ from: `${FROM_NAME} <${FROM_ADDR}>`, to: [m.to], ...(m.replyTo ? { reply_to: m.replyTo } : {}), subject: m.subject, html: m.html, text: m.text }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}`);
  return true;
}

async function viaSmtp(m: Mail) {
  if (!process.env.SMTP_HOST) return false;
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  });
  await transport.sendMail({ from: `${FROM_NAME} <${FROM_ADDR}>`, to: m.to, replyTo: m.replyTo, subject: m.subject, html: m.html, text: m.text });
  return true;
}

export async function sendEmail(mail: Mail) {
  const m = { ...mail, replyTo: mail.replyTo ?? (await replyAddress(mail.to)) };
  for (const provider of [viaBrevo, viaResend, viaSmtp]) {
    try {
      if (await provider(m)) return true;
    } catch (e) {
      console.error(`[email] ${provider.name} failed, trying next provider:`, (e as Error).message);
    }
  }
  if (process.env.NODE_ENV !== "production") {
    console.log(`\n[email:dev] To: ${m.to}\nSubject: ${m.subject}\n${m.text}\n`);
    return true;
  }
  console.error("[email] Not sent:", m.subject.replace(/\d{6}/, "******")); // codes stay out of the logs
  return false;
}

/** Sends after the response. `after` keeps the Vercel function alive until the email has gone out. */
export function sendEmailLater(m: Mail) {
  after(() => sendEmail(m).catch((e) => console.error("[email] send failed", e)));
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function layout(title: string, body: string) {
  return `<!doctype html><html><body style="margin:0;background:#f6f4f3;font-family:Helvetica,Arial,sans-serif;color:#2b1a25">
  <div style="max-width:520px;margin:0 auto;padding:40px 24px">
    <p style="margin:0 0 32px"><img src="${siteUrl()}/email-logo.png" width="178" height="32" alt="Bellabare" style="display:block;border:0;height:32px;width:178px;font-family:Georgia,serif;font-size:24px;color:#2b1a25"></p>
    <h1 style="font-size:20px;font-weight:600;margin:0 0 16px">${esc(title)}</h1>
    ${body}
    <p style="margin-top:40px;font-size:12px;color:#71656b">Bellabare</p>
  </div></body></html>`;
}

const button = (url: string, label: string) =>
  `<p><a href="${esc(url)}" style="display:inline-block;background:#2b1a25;color:#f6f4f3;padding:12px 24px;text-decoration:none;border-radius:999px">${esc(label)}</a></p>`;
const block = (text: string) => `<p style="white-space:pre-wrap;background:#fff;border:1px solid #e0dcdb;padding:16px">${esc(text)}</p>`;
const stopLink = (url: string) => `<p style="font-size:12px;color:#71656b"><a href="${esc(url)}" style="color:#71656b">Stop emails like this</a></p>`;

export const templates = {
  welcome(name: string, url: string) {
    return {
      subject: "Welcome to Bellabare",
      text: `Hi ${name}, your account is ready. You can follow your orders and check out faster from now on. Start here: ${url}`,
      html: layout(`Welcome, ${name}`, `<p>Your account is ready. You can follow your orders and check out faster from now on.</p>${button(url, "Visit the shop")}`),
    };
  },
  // Sent instead of a sign-up code, so the website itself never reveals who has an account
  accountExists(m: { staff: boolean; login: string; forgot: string }) {
    const why = "Someone tried to create a Bellabare account with this email.";
    const ignore = "If it wasn't you, nothing has changed and you can ignore this email.";
    if (m.staff) {
      const note = "It belongs to a staff account, which can't be used for shopping. Please sign up with a different email.";
      return { subject: "This email can't be used to sign up", text: `${why} ${note} ${ignore}`, html: layout("Please use another email", `<p>${why} ${note}</p><p>${ignore}</p>`) };
    }
    return {
      subject: "You already have a Bellabare account",
      text: `${why} You already have one. If it was you, sign in: ${m.login} or choose a new password: ${m.forgot}. ${ignore}`,
      html: layout("You already have an account", `<p>${why} You already have one, so just sign in.</p>${button(m.login, "Sign in")}<p>Forgot your password? <a href="${esc(m.forgot)}" style="color:#2b1a25">Choose a new one</a>.</p><p style="font-size:13px;color:#71656b">${ignore}</p>`),
    };
  },
  newSupport(m: { name: string; subject: string; message: string; url: string }) {
    const name = noLinks(m.name);
    return {
      subject: `New support message from ${name}`,
      text: `${name} wrote: ${m.subject}\n\n${m.message}\n\nReply here: ${m.url}`,
      html: layout("New support message", `<p>From <strong>${esc(name)}</strong>: ${esc(m.subject)}</p>${block(m.message)}${button(m.url, "Open support inbox")}`),
    };
  },
  supportReply(m: { name: string; subject: string; reply: string; original: string }) {
    // Anyone can write to support with someone else's email, so their own words go out without links
    const original = removeLinks(m.original);
    return {
      subject: `Re: ${noLinks(m.subject)}`,
      text: `Hi ${m.name},\n\n${m.reply}\n\nYour message:\n${original}`,
      html: layout("A reply from our team", `<p>Hi ${esc(m.name)},</p><p style="white-space:pre-wrap">${esc(m.reply)}</p><p style="margin-top:32px;font-size:13px;color:#71656b">Your message:</p>${block(original)}`),
    };
  },
  lowStock(m: { items: { name: string; stock: number }[]; url: string }) {
    const lines = m.items.map((i) => (i.stock > 0 ? `${i.name}: ${i.stock} left` : `${i.name}: sold out`));
    return {
      subject: m.items.length === 1 ? `Low stock: ${m.items[0].name}` : `Low stock on ${m.items.length} products`,
      text: `These products are running low:\n\n${lines.join("\n")}\n\nUpdate stock: ${m.url}`,
      html: layout("Running low", `<ul style="padding-left:18px">${lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>${button(m.url, "Update stock")}`),
    };
  },
  // Subjects below never name a product: they can show on a locked phone
  reviewRequest(m: { name: string; products: { name: string; url: string }[]; unsubscribe: string }) {
    return {
      subject: "How was your Bellabare order?",
      text: `Hi ${m.name}, we hope you like your order. A short review helps other customers:\n\n${m.products.map((p) => `${p.name}: ${p.url}`).join("\n")}\n\nStop emails like this: ${m.unsubscribe}`,
      html: layout("How was your order?", `<p>Hi ${esc(m.name)}, we hope you like your order. A short review helps other customers.</p>
        <ul style="padding-left:18px">${m.products.map((p) => `<li style="margin-bottom:8px"><a href="${esc(p.url)}" style="color:#2b1a25">Review ${esc(p.name)}</a></li>`).join("")}</ul>${stopLink(m.unsubscribe)}`),
    };
  },
  bagReminder(m: { name: string; url: string; unsubscribe: string }) {
    return {
      subject: "You left something in your bag",
      text: `Hi ${m.name}, your Bellabare bag is still waiting on the device you used. Open it: ${m.url}\n\nStop emails like this: ${m.unsubscribe}`,
      html: layout("Your bag is still here", `<p>Hi ${esc(m.name)}, your bag is still waiting on the device you used.</p>${button(m.url, "Open your bag")}${stopLink(m.unsubscribe)}`),
    };
  },
  receipt(m: { name: string; number: number; lines: string[]; total: string; trackUrl: string }) {
    return {
      subject: `Payment receipt for order BB-${m.number}`,
      text: `Hi ${m.name}, we've received your payment for order BB-${m.number}.\n\n${m.lines.join("\n")}\n\nPaid: ${m.total}\n\nYour order: ${m.trackUrl}`,
      html: layout("Payment received", `<p>Hi ${esc(m.name)}, we've received your payment for order <strong>BB-${m.number}</strong>.</p>
        <ul style="padding-left:18px">${m.lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul><p>Paid: <strong>${esc(m.total)}</strong></p>${button(m.trackUrl, "View order")}`),
    };
  },
  refund(m: { name: string; number: number; amount: string; trackUrl: string }) {
    return {
      subject: `Refund for order BB-${m.number}`,
      text: `Hi ${m.name}, we've refunded ${m.amount} for order BB-${m.number}. If it hasn't reached you, reply to this email. Your order: ${m.trackUrl}`,
      html: layout("Your refund", `<p>Hi ${esc(m.name)}, we've refunded <strong>${esc(m.amount)}</strong> for order <strong>BB-${m.number}</strong>.</p><p>If it hasn't reached you, reply to this email.</p>${button(m.trackUrl, "View order")}`),
    };
  },
  staffReset(url: string) {
    return {
      subject: "Reset your Bellabare admin password",
      text: `Choose a new admin password here (valid for 30 minutes): ${url}\n\nIf you didn't ask for this, ignore this email and don't share the link.`,
      html: layout("Reset your admin password", `<p>Click below to choose a new admin password. The link is valid for 30 minutes.</p>${button(url, "Choose a new password")}
        <p style="font-size:13px;color:#71656b">If you didn't ask for this, ignore this email and don't share the link.</p>`),
    };
  },
  staffPasswordChanged() {
    return {
      subject: "Your Bellabare admin password was changed",
      text: "Your admin password was just changed with a reset link. If this wasn't you, contact the store owner straight away.",
      html: layout("Your admin password was changed", "<p>It was just changed with a reset link. If this wasn't you, contact the store owner straight away.</p>"),
    };
  },
  otp(name: string, code: string) {
    return {
      subject: `${code} is your Bellabare verification code`,
      text: `Hi ${name}, your Bellabare verification code is ${code}. It expires in 10 minutes. If you didn't request this, ignore this email.`,
      html: layout("Verify your email", `<p>Hi ${esc(name)}, use this code to finish creating your account:</p>
        <p style="font-size:32px;letter-spacing:8px;font-weight:600;background:#fff;border:1px solid #e0dcdb;padding:16px;text-align:center">${code}</p>
        <p style="font-size:13px;color:#71656b">It expires in 10 minutes. If you didn't request this, you can ignore this email.</p>`),
    };
  },
  staffEmailCode(code: string) {
    return {
      subject: `${code} is your Bellabare admin code`,
      text: `Use ${code} to confirm this address for your Bellabare admin account. It expires in 10 minutes. If you didn't request this, ignore this email.`,
      html: layout("Confirm your new admin email", `<p>Enter this code in the admin panel:</p>
        <p style="font-size:32px;letter-spacing:8px;font-weight:600;background:#fff;border:1px solid #e0dcdb;padding:16px;text-align:center">${code}</p>
        <p style="font-size:13px;color:#71656b">It expires in 10 minutes. If you didn't request this, you can ignore this email.</p>`),
    };
  },
  staffSignInCode(code: string, device: string) {
    return {
      subject: `${code} is your Bellabare admin sign-in code`,
      text: `Your admin password was just entered on ${device}. To finish signing in, enter this code: ${code}. It expires in 10 minutes.

If this wasn't you, don't share the code. Change your password straight away from the admin sign-in page ("Forgot password?").`,
      html: layout("Your sign-in code", `<p>Your admin password was just entered on <strong>${esc(device)}</strong>. To finish signing in, enter this code:</p>
        <p style="font-size:32px;letter-spacing:8px;font-weight:600;background:#fff;border:1px solid #e0dcdb;padding:16px;text-align:center">${code}</p>
        <p style="font-size:13px;color:#71656b">It expires in 10 minutes. If this wasn't you, don't share the code, and change your password straight away from the admin sign-in page ("Forgot password?").</p>`),
    };
  },
  staffNewDevice(m: { who: string; device: string; when: string; self: boolean; url: string }) {
    const who = noLinks(m.who);
    const line = m.self ? `Your admin account was just signed in to on ${m.device}, ${m.when}.` : `${who} just signed in to the admin panel on a new device: ${m.device}, ${m.when}.`;
    const advice = m.self ? "If this wasn't you, change your password now. That signs out every device." : "If you don't expect this, deactivate their account from the Team page.";
    return {
      subject: m.self ? "New sign-in to your Bellabare admin account" : `${who} signed in on a new device`,
      text: `${line}

${advice} ${m.url}`,
      html: layout(m.self ? "New sign-in" : "Staff sign-in on a new device", `<p>${esc(line)}</p><p>${esc(advice)}</p>${button(m.url, m.self ? "Open admin" : "Open the Team page")}`),
    };
  },
  moneyDeleted(m: { who: string; what: string; amount: string; when: string }) {
    const who = noLinks(m.who), what = noLinks(m.what);
    return {
      subject: "A Bellabare money record was deleted",
      text: `${who} deleted ${what} (${m.amount}), ${m.when}. If you didn't agree to this, check the audit log and talk to your partner.`,
      html: layout("A money record was deleted", `<p><strong>${esc(who)}</strong> deleted ${esc(what)} (<strong>${esc(m.amount)}</strong>), ${esc(m.when)}.</p><p>If you didn't agree to this, check the audit log and talk to your partner.</p>`),
    };
  },
  ownerInvite(url: string, by: string) {
    const who = noLinks(by);
    return {
      subject: "You've been added as an owner of Bellabare",
      text: `${who} added you as a super admin (owner) of the Bellabare store. Choose your password here (valid for 7 days): ${url}

Only you can change or remove this account once it's set up.`,
      html: layout("You've been added as an owner", `<p><strong>${esc(who)}</strong> added you as a super admin (owner) of the Bellabare store. Choose your password to set up your account. The link is valid for 7 days.</p>${button(url, "Set up my account")}
        <p style="font-size:13px;color:#71656b">Once it's set up, only you can change or remove this account.</p>`),
    };
  },
  ownerFrozen(m: { who: string; by: string; when: string; self: boolean; url: string }) {
    const who = noLinks(m.who), by = noLinks(m.by);
    const lead = m.self ? `${by} froze your admin account for safety, ${m.when}. You've been signed out everywhere.` : `${by} froze ${who}'s admin account for safety, ${m.when}.`;
    const tail = m.self ? "To unlock it, use Forgot password on the admin sign-in page and choose a new password." : "Only they can unlock it, by resetting their password.";
    return {
      subject: m.self ? "Your Bellabare admin account was frozen" : `${who}'s Bellabare admin account was frozen`,
      text: `${lead} ${tail}${m.self ? ` ${m.url}` : ""}`,
      html: layout(m.self ? "Your admin account was frozen" : "An owner account was frozen", `<p>${esc(lead)}</p><p>${esc(tail)}</p>${m.self ? button(m.url, "Unlock my account") : ""}`),
    };
  },
  ownerUnfrozen(m: { who: string; when: string }) {
    const who = noLinks(m.who);
    return {
      subject: `${who}'s Bellabare admin account was unlocked`,
      text: `${who} reset their password and unlocked their admin account, ${m.when}.`,
      html: layout("An owner account was unlocked", `<p><strong>${esc(who)}</strong> reset their password and unlocked their admin account, ${esc(m.when)}.</p>`),
    };
  },
  backupTaken(m: { who: string; when: string }) {
    return {
      subject: "A Bellabare backup was downloaded",
      text: `${noLinks(m.who)} downloaded a full backup of the store's data, ${m.when}. If you don't expect this, change your password and check the audit log.`,
      html: layout("A backup was downloaded", `<p><strong>${esc(noLinks(m.who))}</strong> downloaded a full backup of the store's data, ${esc(m.when)}.</p><p>If you don't expect this, change your password and check the audit log.</p>`),
    };
  },
  staffEmailChanged(email: string) {
    return {
      subject: "Your Bellabare admin email was changed",
      text: `Your admin sign-in email is now ${email}. If this wasn't you, contact the store owner straight away.`,
      html: layout("Your admin email was changed", `<p>Your admin sign-in email is now <strong>${esc(email)}</strong>.</p><p>If this wasn't you, contact the store owner straight away.</p>`),
    };
  },
  reset(name: string, url: string) {
    return {
      subject: "Reset your Bellabare password",
      text: `Hi ${name}, reset your password here (valid for 30 minutes): ${url}`,
      html: layout("Reset your password", `<p>Hi ${esc(name)}, click below to choose a new password. The link is valid for 30 minutes.</p>
        <p><a href="${esc(url)}" style="display:inline-block;background:#2b1a25;color:#f6f4f3;padding:12px 24px;text-decoration:none;border-radius:999px">Reset password</a></p>
        <p style="font-size:13px;color:#71656b">If you didn't ask for this, no action is needed.</p>`),
    };
  },
  orderPlaced(o: { name: string; number: number; total: string; trackUrl: string; confirmed?: boolean }) {
    return {
      subject: `Order BB-${o.number} received`,
      text: `Thanks ${o.name}! We've received order BB-${o.number} (${o.total}, cash on delivery). Track it: ${o.trackUrl}`,
      html: layout(`Thank you, ${o.name}`, `<p>We've received your order <strong>BB-${o.number}</strong>. Total due on delivery: <strong>${esc(o.total)}</strong>.</p>
        <p>${o.confirmed ? "It's confirmed, and we'll email you when it's on its way." : "We'll call to confirm before dispatch."}</p>
        <p><a href="${esc(o.trackUrl)}" style="display:inline-block;background:#2b1a25;color:#f6f4f3;padding:12px 24px;text-decoration:none;border-radius:999px">Track your order</a></p>`),
    };
  },
  newOrder(m: { number: number; name: string; city: string; total: string; url: string; items: { name: string; size: string; color: string; quantity: number }[] }) {
    const o = { ...m, name: noLinks(m.name), city: noLinks(m.city) };
    const lines = o.items.map((i) => `${i.quantity} x ${i.name}${[i.color, i.size].filter(Boolean).length ? ` (${[i.color, i.size].filter(Boolean).join(", ")})` : ""}`);
    return {
      subject: `New order BB-${o.number}: ${o.total}`,
      text: `New order BB-${o.number} from ${o.name}, ${o.city}. Total ${o.total}, cash on delivery.\n\n${lines.join("\n")}\n\nOpen it: ${o.url}`,
      html: layout(`New order BB-${o.number}`, `<p><strong>${esc(o.name)}</strong>, ${esc(o.city)}</p>
        <ul style="padding-left:18px">${lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>
        <p>Total: <strong>${esc(o.total)}</strong>, cash on delivery.</p>
        <p><a href="${esc(o.url)}" style="display:inline-block;background:#2b1a25;color:#f6f4f3;padding:12px 24px;text-decoration:none;border-radius:999px">Open the order</a></p>`),
    };
  },
  tracking(o: { name: string; number: number; courier: string; tracking: string; courierUrl: string; trackUrl: string }) {
    const by = o.courier ? ` with ${o.courier}` : "";
    return {
      subject: `Tracking number for order BB-${o.number}`,
      text: `Hi ${o.name}, order BB-${o.number} is on its way${by}. Tracking number: ${o.tracking}. ${o.courierUrl ? `Courier page: ${o.courierUrl} ` : ""}Your order: ${o.trackUrl}`,
      html: layout("Your tracking number", `<p>Hi ${esc(o.name)}, order <strong>BB-${o.number}</strong> is on its way${esc(by)}.</p>
        <p>Tracking number: <strong>${esc(o.tracking)}</strong></p>
        ${o.courierUrl ? `<p><a href="${esc(o.courierUrl)}" style="color:#2b1a25">See it on the courier's website</a></p>` : ""}
        <p><a href="${esc(o.trackUrl)}" style="display:inline-block;background:#2b1a25;color:#f6f4f3;padding:12px 24px;text-decoration:none;border-radius:999px">View order</a></p>`),
    };
  },
  orderStatus(o: {
    name: string; number: number; status: string; trackUrl: string; total: string;
    courier?: string; tracking?: string; courierUrl?: string;
    paid?: string; alreadyPaid?: string; why?: string; shopUrl?: string; contactPhone?: string;
  }) {
    const n = `BB-${o.number}`;
    const ask = o.contactPhone ? `Questions? Call or WhatsApp us on ${o.contactPhone}.` : "";
    const trackLines = o.tracking ? [o.courier ? `Courier: ${o.courier}` : "", `Tracking number: ${o.tracking}`].filter(Boolean) : [];
    const trackHtml = trackLines.length
      ? `<p style="background:#fff;border:1px solid #e0dcdb;padding:16px;margin:0 0 16px">${trackLines.map(esc).join("<br>")}${o.courierUrl ? `<br><a href="${esc(o.courierUrl)}" style="color:#2b1a25">See it on the courier's website</a>` : ""}</p>`
      : "";
    const view = button(o.trackUrl, "View your order");
    const foot = (t: string) => (t ? `<p style="font-size:13px;color:#71656b">${esc(t)}</p>` : "");

    let subject: string, title: string, lines: string[], html: string;
    if (o.status === "CONFIRMED") {
      subject = `Order ${n} is confirmed`;
      title = "Your order is confirmed";
      lines = [
        `Hi ${o.name}, good news: we've confirmed your order ${n} and we're getting it ready.`,
        `We'll email you again as soon as it's on its way.`,
        o.alreadyPaid ? `It's already paid, so there's nothing to pay on delivery.` : `Amount to pay on delivery: ${o.total}.`,
      ];
      html = lines.map((l) => `<p>${esc(l)}</p>`).join("") + view;
    } else if (o.status === "SHIPPED") {
      subject = `Order ${n} is on its way`;
      title = "Your order is on its way";
      lines = [
        `Hi ${o.name}, your order ${n} has left us and is with the courier.`,
        o.alreadyPaid ? `It's already paid, so there's nothing to pay on delivery.` : `Please keep ${o.total} ready in cash for the rider.`,
      ];
      html = `<p>${esc(lines[0])}</p>${trackHtml}<p>${esc(lines[1])}</p>${view}`;
      lines.splice(1, 0, ...trackLines, ...(o.courierUrl ? [`Courier page: ${o.courierUrl}`] : []));
    } else if (o.status === "DELIVERED") {
      subject = `Order ${n} was delivered`;
      title = "Your order was delivered";
      lines = [
        `Hi ${o.name}, your order ${n} has been delivered. Thank you for shopping with Bellabare.`,
        ...(o.paid ? [`Payment received: ${o.paid}. Keep this email as your receipt.`] : []),
        `If anything isn't right, let us know and we'll help.`,
      ];
      html = lines.map((l) => `<p>${esc(l)}</p>`).join("") + view;
    } else if (o.status === "CANCELLED") {
      subject = `Order ${n} has been cancelled`;
      title = "Your order has been cancelled";
      const money = o.alreadyPaid
        ? `You paid ${o.alreadyPaid} for it. We'll send it back to you and email you when the refund is done.`
        : `You don't need to pay anything.`;
      lines = [
        `Hi ${o.name}, we're sorry: your order ${n} has been cancelled.`,
        ...(o.why ? [`Why: ${o.why}`] : []),
        money,
        `If you didn't expect this, or you'd like to order again, just get in touch.`,
      ];
      html = `<p>${esc(lines[0])}</p>${o.why ? `<p style="background:#fff;border:1px solid #e0dcdb;padding:16px;margin:0 0 16px"><strong>Why:</strong> ${esc(o.why)}</p>` : ""}<p>${esc(money)}</p><p>${esc(lines[lines.length - 1])}</p>${o.shopUrl ? button(o.shopUrl, "Visit the shop") : ""}<p><a href="${esc(o.trackUrl)}" style="color:#2b1a25">View the order</a></p>`;
    } else {
      subject = `Order ${n} was updated`;
      title = "Your order was updated";
      lines = [`Hi ${o.name}, your order ${n} has been updated.`];
      html = `<p>${esc(lines[0])}</p>${view}`;
    }
    return {
      subject,
      text: `${lines.join("\n\n")}\n\nYour order: ${o.trackUrl}${ask ? `\n\n${ask}` : ""}`,
      html: layout(title, html + foot(ask)),
    };
  },
};

export function siteUrl() {
  return (process.env.SITE_URL || "http://localhost:3000").replace(/\/$/, "");
}

/** "4 Dec 2026, 2:15 pm", in Pakistan time, for emails. */
export const emailTime = (d = new Date()) => d.toLocaleString("en-GB", { timeZone: "Asia/Karachi", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true }) + " (Pakistan time)";
