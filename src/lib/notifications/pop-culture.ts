import type { NotificationType } from "@prisma/client";

function pickRandom<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)]!;
}

const ASSIGNED_QUIPS = [
  "Your mission, should you choose to accept it",
  "I choose you!",
  "With great power comes great responsibility",
  "New quest unlocked",
  "This is the way",
  "The Force is calling",
  "You're up to bat",
] as const;

const COLLABORATOR_QUIPS = [
  "Avengers, assemble!",
  "Player 2 has entered the game",
  "Welcome to the Fellowship",
  "Partner in crime unlocked",
  "You've been drafted to the squad",
] as const;

const DONE_QUIPS = [
  "Mission accomplished!",
  "And that's a wrap!",
  "Victory Royale!",
  "Flawless victory",
  "Level cleared!",
  "Mic drop",
  "Achievement unlocked",
] as const;

const QA_REVIEW_QUIPS = [
  "Time for the Council's verdict",
  "Show me what you got!",
  "Into the testing chamber",
  "The judges are ready",
] as const;

const QA_RETURNED_QUIPS = [
  "Plot twist — back to QA",
  "One does not simply skip QA",
  "Hold on, Captain — back to review",
] as const;

const QA_BYPASS_QUIPS = [
  "Wait, that's illegal!",
  "Red alert on the bridge!",
  "Houston, QA was bypassed",
] as const;

const BLOCKED_QUIPS = [
  "Houston, we have a problem",
  "You shall not pass!",
  "It's a trap!",
  "Roadblock ahead, Chief",
] as const;

const IN_PROGRESS_QUIPS = [
  "It's showtime!",
  "Game on!",
  "Punch it, Chewie!",
  "Locked and loaded",
  "Here we go!",
] as const;

const NOTE_SHARED_QUIPS = [
  "The sacred texts!",
  "Secret scrolls unlocked",
  "Intel drop",
  "Classified briefing shared",
] as const;

const GENERIC_UPDATE_QUIPS = [
  "Plot update",
  "Fresh off the wire",
  "Status report",
  "Meanwhile, in the multiverse",
] as const;

const COMMENT_QUIPS = [
  "The plot thickens",
  "New dialogue unlocked",
  "Incoming transmission",
  "Hot off the press",
  "Someone dropped a take",
] as const;

const MENTION_QUIPS = [
  "Bat-Signal lit!",
  "You've been summoned",
  "Paging the main character",
  "Gondor calls for aid!",
  "Ears burning?",
  "Obi-Wan, you're our only hope",
] as const;

const REMINDER_QUIPS = [
  "Time-Turner alert!",
  "Remember, remember",
  "Future you is calling",
  "DeLorean reminder",
] as const;

const DEADLINE_QUIPS = [
  "Final countdown!",
  "Winter is coming (and so is this due date)",
  "Clock's ticking, Agent",
  "Beat the buzzer!",
  "24 hours on the clock",
] as const;

const PROJECT_ADDED_QUIPS = [
  "Welcome to the crew!",
  "You're in the endgame now",
  "New campaign started",
  "Welcome to the League",
  "A new challenger approaches",
] as const;

const POKE_QUIPS = [
  "Wake up, Neo!",
  "Hey! Listen!",
  "Knock, knock, Penny!",
  "Earth to you!",
  "Bzzzt! Incoming ping",
] as const;

const MEETING_QUIPS = [
  "Assemble at the Round Table",
  "War room is live",
  "Council is now in session",
  "Huddle up, squad!",
  "Suit up — meeting time",
] as const;

function pickPopCulturePrefix(
  type: NotificationType,
  title: string,
  message: string
): string {
  const combined = `${title} ${message}`.toLowerCase();

  switch (type) {
    case "TASK_ASSIGNED":
      if (combined.includes("collaborator")) {
        return pickRandom(COLLABORATOR_QUIPS);
      }
      return pickRandom(ASSIGNED_QUIPS);

    case "TASK_UPDATED":
      if (combined.includes("qa bypass")) {
        return pickRandom(QA_BYPASS_QUIPS);
      }
      if (combined.includes("returned to qa")) {
        return pickRandom(QA_RETURNED_QUIPS);
      }
      if (
        combined.includes("moved to done") ||
        combined.includes("all subtasks complete") ||
        combined.includes("marked") && combined.includes("done")
      ) {
        return pickRandom(DONE_QUIPS);
      }
      if (combined.includes("in review") || combined.includes("qa")) {
        return pickRandom(QA_REVIEW_QUIPS);
      }
      if (combined.includes("blocked")) {
        return pickRandom(BLOCKED_QUIPS);
      }
      if (combined.includes("in progress")) {
        return pickRandom(IN_PROGRESS_QUIPS);
      }
      if (combined.includes("note")) {
        return pickRandom(NOTE_SHARED_QUIPS);
      }
      return pickRandom(GENERIC_UPDATE_QUIPS);

    case "COMMENT_ADDED":
      return pickRandom(COMMENT_QUIPS);

    case "MENTION":
      return pickRandom(MENTION_QUIPS);

    case "DEADLINE_APPROACHING":
      if (combined.includes("reminder")) {
        return pickRandom(REMINDER_QUIPS);
      }
      return pickRandom(DEADLINE_QUIPS);

    case "PROJECT_ADDED":
      return pickRandom(PROJECT_ADDED_QUIPS);

    case "POKE":
      return pickRandom(POKE_QUIPS);

    case "MEETING":
      return pickRandom(MEETING_QUIPS);

    default:
      return pickRandom(GENERIC_UPDATE_QUIPS);
  }
}

/**
 * Adds a witty, context-aware pop-culture prefix to notification titles
 * while keeping all factual details intact and preserving special prefixes
 * (such as "📅" used by meeting reminder detection).
 */
export function formatPopCultureNotification(params: {
  type: NotificationType;
  title: string;
  message: string;
}): { title: string; message: string } {
  const rawTitle = params.title.trim();
  const rawMessage = params.message.trim();

  // Avoid double-formatting if already decorated with our separator
  if (rawTitle.includes(" · ")) {
    return { title: rawTitle, message: rawMessage };
  }

  const quip = pickPopCulturePrefix(params.type, rawTitle, rawMessage);

  // Preserve leading "📅" emoji on meeting reminder notifications so
  // client-side isMeetingReminderNotification() keeps matching reliably.
  if (params.type === "MEETING" && rawTitle.startsWith("📅")) {
    const rest = rawTitle.replace(/^📅\s*/, "");
    return {
      title: `📅 ${quip} · ${rest}`,
      message: rawMessage,
    };
  }

  return {
    title: `${quip} · ${rawTitle}`,
    message: rawMessage,
  };
}
