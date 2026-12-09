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
  const subject = `Reminder: ${params.taskKey} is due tomorrow (${params.dueDateLabel})`;
  const text = [
    `Hi ${params.assigneeName},`,
    "",
    `This is a reminder that your assigned task in ${params.projectName} is due tomorrow:`,
    "",
    `Task: ${params.taskKey} — ${params.taskTitle}`,
    `Due Date: ${params.dueDateLabel}`,
    `Open Task: ${params.taskUrl}`,
    "",
    "— Taskquay Work Management",
  ].join("\n");

  const html = `
<!DOCTYPE html>
<html>
  <body style="margin:0;padding:24px;background:#F7F8FA;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#20232B;">
    <div style="max-width:540px;margin:0 auto;background:#FFFFFF;border:1px solid #EAECF0;border-radius:12px;overflow:hidden;">
      <div style="background:#B55E27;padding:18px 24px;color:#FFFFFF;">
        <div style="font-size:15px;font-weight:700;letter-spacing:0.2px;">Taskquay · Deadline Reminder</div>
      </div>
      <div style="padding:24px;">
        <p style="margin:0 0 12px;font-size:14px;">Hi <strong>${params.assigneeName}</strong>,</p>
        <p style="margin:0 0 18px;font-size:14px;color:#525866;line-height:1.5;">
          Your assigned task in <strong>${params.projectName}</strong> is due in less than 24 hours:
        </p>
        <div style="background:#F7F8FA;border:1px solid #EAECF0;border-radius:8px;padding:14px 16px;margin-bottom:20px;">
          <div style="font-size:11px;font-family:monospace;color:#B55E27;font-weight:700;">${params.taskKey}</div>
          <div style="font-size:15px;font-weight:600;color:#20232B;margin-top:4px;">${params.taskTitle}</div>
          <div style="font-size:12px;color:#DC2626;font-weight:600;margin-top:8px;">Due: ${params.dueDateLabel}</div>
        </div>
        <a href="${params.taskUrl}" style="display:inline-block;background:#B55E27;color:#FFFFFF;text-decoration:none;font-size:13px;font-weight:600;padding:10px 18px;border-radius:8px;">
          Open Task in Taskquay
        </a>
      </div>
      <div style="border-top:1px solid #EAECF0;padding:12px 24px;font-size:11px;color:#9CA3AF;">
        Sent automatically 1 day before the task due date · Taskquay
      </div>
    </div>
  </body>
</html>`.trim();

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
  const prefix = params.itemKey ? `${params.itemKey}: ` : "";
  const subject = `Reminder: ${prefix}${params.itemTitle}`;
  const text = [
    `Hi ${params.recipientName},`,
    "",
    `Here is your scheduled reminder from Taskquay (${params.contextLabel}):`,
    "",
    `${prefix}${params.itemTitle}`,
    `Scheduled for: ${params.reminderTimeLabel}`,
    `Open in Taskquay: ${params.itemUrl}`,
    "",
    "— Taskquay Work Management",
  ].join("\n");

  const html = `
<!DOCTYPE html>
<html>
  <body style="margin:0;padding:24px;background:#F7F8FA;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#20232B;">
    <div style="max-width:540px;margin:0 auto;background:#FFFFFF;border:1px solid #EAECF0;border-radius:12px;overflow:hidden;">
      <div style="background:#B55E27;padding:18px 24px;color:#FFFFFF;">
        <div style="font-size:15px;font-weight:700;letter-spacing:0.2px;">Taskquay · Scheduled Reminder</div>
      </div>
      <div style="padding:24px;">
        <p style="margin:0 0 12px;font-size:14px;">Hi <strong>${params.recipientName}</strong>,</p>
        <p style="margin:0 0 18px;font-size:14px;color:#525866;line-height:1.5;">
          Here is your scheduled reminder for <strong>${params.contextLabel}</strong>:
        </p>
        <div style="background:#F7F8FA;border:1px solid #EAECF0;border-radius:8px;padding:14px 16px;margin-bottom:20px;">
          ${
            params.itemKey
              ? `<div style="font-size:11px;font-family:monospace;color:#B55E27;font-weight:700;">${params.itemKey}</div>`
              : ""
          }
          <div style="font-size:15px;font-weight:600;color:#20232B;margin-top:4px;">${params.itemTitle}</div>
          <div style="font-size:12px;color:#B55E27;font-weight:600;margin-top:8px;">Reminder: ${params.reminderTimeLabel}</div>
        </div>
        <a href="${params.itemUrl}" style="display:inline-block;background:#B55E27;color:#FFFFFF;text-decoration:none;font-size:13px;font-weight:600;padding:10px 18px;border-radius:8px;">
          Open in Taskquay
        </a>
      </div>
      <div style="border-top:1px solid #EAECF0;padding:12px 24px;font-size:11px;color:#9CA3AF;">
        Sent to both your email and Taskquay web app · Taskquay
      </div>
    </div>
  </body>
</html>`.trim();

  return sendEmail({ to: params.to, subject, html, text });
}
