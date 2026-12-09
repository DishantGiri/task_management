import nodemailer from "nodemailer";

/**
 * Transactional email helper for Taskquay.
 *
 * Priority order:
 * 1. SMTP (`SMTP_USER` + `SMTP_PASS` or `APP_PASSWORD`, defaults to Gmail/Workspace `smtp.gmail.com:465`)
 * 2. Resend API (`RESEND_API_KEY` + optional `EMAIL_FROM`)
 * 3. Custom HTTP Mailer / Webhook (`EMAIL_WEBHOOK_URL` + optional `EMAIL_WEBHOOK_SECRET`)
 * 4. Safe console preview fallback when no external email provider is configured yet
 */

const SMTP_HOST = process.env.SMTP_HOST || "smtp.gmail.com";
const SMTP_PORT = Number(process.env.SMTP_PORT || "465");
const SMTP_USER = process.env.SMTP_USER || "";
const SMTP_PASS = process.env.SMTP_PASS || process.env.APP_PASSWORD || "";
const EMAIL_FROM =
  process.env.EMAIL_FROM ||
  (SMTP_USER
    ? `Taskquay <${SMTP_USER}>`
    : "Taskquay <notifications@lakshya.dailyworkreport.com>");
const RESEND_API_KEY = process.env.RESEND_API_KEY || "";
const EMAIL_WEBHOOK_URL = process.env.EMAIL_WEBHOOK_URL || "";
const EMAIL_WEBHOOK_SECRET = process.env.EMAIL_WEBHOOK_SECRET || "";
const APP_BASE_URL = (
  process.env.NEXT_PUBLIC_APP_URL ||
  process.env.AUTH_URL ||
  "https://lakshya.dailyworkreport.com"
).replace(/\/+$/, "");

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderCleanReminderEmail(params: {
  heading: string;
  bodyHtml: string;
  ctaLabel: string;
  ctaUrl: string;
  noteHtml: string;
  footerReason: string;
}): string {
  const logoUrl = `${APP_BASE_URL}/brand-logo.png`;
  return `<!DOCTYPE html>
<html>
  <body style="margin:0;padding:0;background:#FFFFFF;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111827;-webkit-font-smoothing:antialiased;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#FFFFFF;">
      <tr>
        <td align="left" style="padding:36px 24px 40px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;margin:0 auto;">
            <tr>
              <td style="padding-bottom:24px;">
                <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td style="vertical-align:middle;padding-right:10px;">
                      <img src="${logoUrl}" width="32" height="32" alt="Taskquay" style="display:block;width:32px;height:32px;border:0;outline:none;" />
                    </td>
                    <td style="vertical-align:middle;font-size:16px;font-weight:700;color:#111827;letter-spacing:-0.01em;">
                      Taskquay
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding-bottom:14px;">
                <h1 style="margin:0;font-size:22px;line-height:1.3;font-weight:700;color:#111827;letter-spacing:-0.02em;">
                  ${params.heading}
                </h1>
              </td>
            </tr>
            <tr>
              <td style="padding-bottom:24px;font-size:15px;line-height:1.6;color:#374151;">
                ${params.bodyHtml}
              </td>
            </tr>
            <tr>
              <td style="padding-bottom:28px;">
                <a href="${escapeHtml(params.ctaUrl)}" style="display:inline-block;background:#C96A34;color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:600;padding:12px 24px;border-radius:8px;">
                  ${escapeHtml(params.ctaLabel)}
                </a>
              </td>
            </tr>
            <tr>
              <td style="padding-bottom:28px;font-size:13.5px;line-height:1.6;color:#4B5563;">
                ${params.noteHtml}
              </td>
            </tr>
            <tr>
              <td style="border-top:1px solid #EAECEF;padding-top:16px;font-size:12px;line-height:1.6;color:#9CA3AF;">
                <div>Taskquay &bull; Company Work Management</div>
                <div>${escapeHtml(params.footerReason)}</div>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

let cachedTransporter: nodemailer.Transporter | null = null;

function getSmtpTransporter(): nodemailer.Transporter | null {
  if (!SMTP_USER || !SMTP_PASS) return null;
  if (!cachedTransporter) {
    cachedTransporter = nodemailer.createTransport({
      host: SMTP_HOST,
      port: SMTP_PORT,
      secure: SMTP_PORT === 465,
      auth: {
        user: SMTP_USER,
        pass: SMTP_PASS.replace(/\s+/g, ""),
      },
    });
  }
  return cachedTransporter;
}

export interface EmailSendResult {
  sent: boolean;
  provider: "smtp" | "resend" | "webhook" | "console-preview";
  error?: string;
}

export async function sendEmail(params: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<EmailSendResult> {
  const transporter = getSmtpTransporter();
  if (transporter) {
    try {
      await transporter.sendMail({
        from: EMAIL_FROM,
        to: params.to,
        subject: params.subject,
        html: params.html,
        text: params.text,
      });
      return { sent: true, provider: "smtp" };
    } catch (err) {
      console.error("[Taskquay SMTP Error]:", err);
      return {
        sent: false,
        provider: "smtp",
        error: err instanceof Error ? err.message : "SMTP send failed",
      };
    }
  }

  if (RESEND_API_KEY) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: EMAIL_FROM,
          to: [params.to],
          subject: params.subject,
          html: params.html,
          text: params.text,
        }),
      });
      if (!res.ok) {
        const body = await res.text().catch(() => "");
        return {
          sent: false,
          provider: "resend",
          error: `Resend HTTP ${res.status}: ${body.slice(0, 160)}`,
        };
      }
      return { sent: true, provider: "resend" };
    } catch (err) {
      return {
        sent: false,
        provider: "resend",
        error: err instanceof Error ? err.message : "Resend request failed",
      };
    }
  }

  if (EMAIL_WEBHOOK_URL) {
    try {
      const res = await fetch(EMAIL_WEBHOOK_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(EMAIL_WEBHOOK_SECRET
            ? { Authorization: `Bearer ${EMAIL_WEBHOOK_SECRET}` }
            : {}),
        },
        body: JSON.stringify({
          from: EMAIL_FROM,
          to: params.to,
          subject: params.subject,
          html: params.html,
          text: params.text,
        }),
      });
      if (!res.ok) {
        return {
          sent: false,
          provider: "webhook",
          error: `Webhook HTTP ${res.status}`,
        };
      }
      return { sent: true, provider: "webhook" };
    } catch (err) {
      return {
        sent: false,
        provider: "webhook",
        error: err instanceof Error ? err.message : "Webhook request failed",
      };
    }
  }

  // Safe local preview when no mail provider key is configured yet
  console.info(
    `[Taskquay Email Preview] To: ${params.to} | Subject: ${params.subject}\n${params.text}`
  );
  return { sent: true, provider: "console-preview" };
}

export async function sendDeadlineReminderEmail(params: {
  to: string;
  assigneeName: string;
  taskKey: string;
  taskTitle: string;
  projectName: string;
  dueDateLabel: string;
  taskUrl: string;
}): Promise<EmailSendResult> {
  const firstName = params.assigneeName.trim().split(/\s+/)[0] || params.assigneeName;
  const subject = `Reminder: ${params.taskKey} is due tomorrow (${params.dueDateLabel})`;
  const text = [
    `Hi ${params.assigneeName},`,
    "",
    `Your assigned task "${params.taskKey} — ${params.taskTitle}" in ${params.projectName} is due on ${params.dueDateLabel}.`,
    "",
    `Open Task: ${params.taskUrl}`,
    "",
    "Taskquay · Company Work Management",
  ].join("\n");

  const html = renderCleanReminderEmail({
    heading: `Heads up, ${escapeHtml(firstName)}`,
    bodyHtml: `Your task <strong>${escapeHtml(params.taskKey)} — ${escapeHtml(params.taskTitle)}</strong> in <strong>${escapeHtml(params.projectName)}</strong> is due on <strong>${escapeHtml(params.dueDateLabel)}</strong>.`,
    ctaLabel: "Open Task",
    ctaUrl: params.taskUrl,
    noteHtml: `Review your progress or update its status in Taskquay before the deadline.`,
    footerReason: "You received this email because this task is due within 24 hours in Taskquay.",
  });

  return sendEmail({ to: params.to, subject, html, text });
}

export async function sendCustomReminderEmail(params: {
  to: string;
  recipientName: string;
  itemTitle: string;
  itemKey?: string | null;
  contextLabel: string;
  reminderTimeLabel: string;
  itemUrl: string;
}): Promise<EmailSendResult> {
  const firstName = params.recipientName.trim().split(/\s+/)[0] || params.recipientName;
  const prefix = params.itemKey ? `${params.itemKey}: ` : "";
  const subject = `Reminder: ${prefix}${params.itemTitle}`;
  const text = [
    `Hi ${params.recipientName},`,
    "",
    `Quick reminder for "${prefix}${params.itemTitle}" (${params.contextLabel}), scheduled for ${params.reminderTimeLabel}.`,
    "",
    `Open in Taskquay: ${params.itemUrl}`,
    "",
    "Taskquay · Company Work Management",
  ].join("\n");

  const html = renderCleanReminderEmail({
    heading: `Reminder for ${escapeHtml(firstName)}`,
    bodyHtml: `Just a quick nudge about <strong>${escapeHtml(prefix)}${escapeHtml(params.itemTitle)}</strong> in <strong>${escapeHtml(params.contextLabel)}</strong>, scheduled for ${escapeHtml(params.reminderTimeLabel)}.`,
    ctaLabel: "Open Taskquay",
    ctaUrl: params.itemUrl,
    noteHtml: `You can mark it done or reschedule the reminder anytime right from your workspace.`,
    footerReason: "You received this email because you scheduled a reminder in Taskquay.",
  });

  return sendEmail({ to: params.to, subject, html, text });
}
