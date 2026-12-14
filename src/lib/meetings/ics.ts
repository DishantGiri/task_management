import type { MeetingRecurrence } from "@prisma/client";

function formatIcsUtc(date: Date): string {
  return date
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
}

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function recurrenceToRrule(
  recurrence: MeetingRecurrence,
  until?: Date | null
): string | null {
  if (recurrence === "NONE") return null;
  let rule = "";
  switch (recurrence) {
    case "DAILY":
      rule = "FREQ=DAILY";
      break;
    case "WEEKLY":
      rule = "FREQ=WEEKLY";
      break;
    case "BIWEEKLY":
      rule = "FREQ=WEEKLY;INTERVAL=2";
      break;
    case "MONTHLY":
      rule = "FREQ=MONTHLY";
      break;
  }
  if (until) {
    rule += `;UNTIL=${formatIcsUtc(until)}`;
  }
  return rule;
}

export function buildMeetingIcs(params: {
  id: string;
  code: string;
  title: string;
  description?: string | null;
  startsAt: Date;
  durationMin: number;
  timezone: string;
  recurrence: MeetingRecurrence;
  recurrenceEndAt?: Date | null;
  remindMinutes: number;
  joinUrl: string;
  organizerName: string;
  organizerEmail: string;
  cancelled?: boolean;
}): string {
  const end = new Date(
    params.startsAt.getTime() + params.durationMin * 60_000
  );
  const rrule = recurrenceToRrule(params.recurrence, params.recurrenceEndAt);
  const desc = [
    params.description?.trim(),
    `Join Taskquay Meeting: ${params.joinUrl}`,
    `Meeting code: ${params.code}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Taskquay//Taskquay Meetings//EN",
    "CALSCALE:GREGORIAN",
    `METHOD:${params.cancelled ? "CANCEL" : "REQUEST"}`,
    "BEGIN:VEVENT",
    `UID:${params.id}@taskquay.meetings`,
    `DTSTAMP:${formatIcsUtc(new Date())}`,
    `DTSTART:${formatIcsUtc(params.startsAt)}`,
    `DTEND:${formatIcsUtc(end)}`,
    rrule ? `RRULE:${rrule}` : "",
    `SUMMARY:${escapeIcsText(params.title)}`,
    `DESCRIPTION:${escapeIcsText(desc)}`,
    `LOCATION:${escapeIcsText(params.joinUrl)}`,
    `URL:${params.joinUrl}`,
    `ORGANIZER;CN=${escapeIcsText(params.organizerName)}:mailto:${params.organizerEmail}`,
    `STATUS:${params.cancelled ? "CANCELLED" : "CONFIRMED"}`,
    ...(params.remindMinutes > 0 && !params.cancelled
      ? [
          "BEGIN:VALARM",
          `TRIGGER:-PT${params.remindMinutes}M`,
          "ACTION:DISPLAY",
          `DESCRIPTION:${escapeIcsText(params.title)}`,
          "END:VALARM",
        ]
      : []),
    "END:VEVENT",
    "END:VCALENDAR",
  ].filter(Boolean);

  return lines.join("\r\n");
}
