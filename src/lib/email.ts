import "server-only";
import nodemailer from "nodemailer";
import { after } from "next/server";

/**
 * Same delivery chain as Aura: Brevo HTTP API → Resend API → SMTP (nodemailer).
 * With nothing configured (local dev), emails are printed to the server console instead.
 */

type Mail = { to: string; subject: string; html: string; text: string };

const FROM_NAME = process.env.EMAIL_FROM_NAME || "Bellabare";
const FROM_ADDR = process.env.EMAIL_FROM || "no-reply@bellabare.com";

async function viaBrevo(m: Mail) {
  if (!process.env.BREVO_API_KEY) return false;
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": process.env.BREVO_API_KEY, "content-type": "application/json" },
    body: JSON.stringify({ sender: { name: FROM_NAME, email: FROM_ADDR }, to: [{ email: m.to }], subject: m.subject, htmlContent: m.html, textContent: m.text }),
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
    body: JSON.stringify({ from: `${FROM_NAME} <${FROM_ADDR}>`, to: [m.to], subject: m.subject, html: m.html, text: m.text }),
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
  await transport.sendMail({ from: `${FROM_NAME} <${FROM_ADDR}>`, to: m.to, subject: m.subject, html: m.html, text: m.text });
  return true;
}

export async function sendEmail(m: Mail) {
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
  console.error("[email] No provider configured; email not sent:", m.subject);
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
    <p style="font-family:Georgia,serif;font-size:28px;margin:0 0 32px">Bellabare</p>
    <h1 style="font-size:20px;font-weight:600;margin:0 0 16px">${esc(title)}</h1>
    ${body}
    <p style="margin-top:40px;font-size:12px;color:#71656b">Bellabare · Discreet packaging on every order</p>
  </div></body></html>`;
}

export const templates = {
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
  orderPlaced(o: { name: string; number: number; total: string; trackUrl: string }) {
    return {
      subject: `Order BB-${o.number} received`,
      text: `Thanks ${o.name}! We've received order BB-${o.number} (${o.total}, cash on delivery). Track it: ${o.trackUrl}`,
      html: layout(`Thank you, ${o.name}`, `<p>We've received your order <strong>BB-${o.number}</strong>. Total due on delivery: <strong>${esc(o.total)}</strong>.</p>
        <p>We'll call to confirm before dispatch.</p>
        <p><a href="${esc(o.trackUrl)}" style="display:inline-block;background:#2b1a25;color:#f6f4f3;padding:12px 24px;text-decoration:none;border-radius:999px">Track your order</a></p>`),
    };
  },
  newOrder(o: { number: number; name: string; city: string; total: string; url: string; items: { name: string; size: string; color: string; quantity: number }[] }) {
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
  orderStatus(o: { name: string; number: number; status: string; trackUrl: string; courier?: string; tracking?: string; courierUrl?: string }) {
    const extra = o.tracking && o.status !== "CANCELLED"
      ? `<p>${o.courier ? `Courier: ${esc(o.courier)}<br>` : ""}Tracking number: <strong>${esc(o.tracking)}</strong></p>${o.courierUrl ? `<p><a href="${esc(o.courierUrl)}" style="color:#2b1a25">See it on the courier's website</a></p>` : ""}`
      : "";
    return {
      subject: `Order BB-${o.number} is ${o.status.toLowerCase()}`,
      text: `Hi ${o.name}, your order BB-${o.number} is now ${o.status.toLowerCase()}. ${o.tracking && o.status !== "CANCELLED" ? `Tracking: ${o.tracking}. ` : ""}Track: ${o.trackUrl}`,
      html: layout(`Your order is ${o.status.toLowerCase()}`, `<p>Hi ${esc(o.name)}, order <strong>BB-${o.number}</strong> has been updated.</p>${extra}
        <p><a href="${esc(o.trackUrl)}" style="display:inline-block;background:#2b1a25;color:#f6f4f3;padding:12px 24px;text-decoration:none;border-radius:999px">View order</a></p>`),
    };
  },
};

export function siteUrl() {
  return (process.env.SITE_URL || "http://localhost:3000").replace(/\/$/, "");
}
