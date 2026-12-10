"use client";

import { useMemo } from "react";
import Link from "next/link";
import { format, isToday, isTomorrow } from "date-fns";
import { CalendarClock, ImagePlus, Trophy, Users } from "@/components/icons";
import { UserAvatar } from "@/components/ui/avatar";
import { useChat } from "@/components/chat/chat-provider";
import { cn } from "@/lib/utils";

type Person = { id: string; name: string; avatarUrl: string | null };

export type FeedSidebarData = {
  upcomingMeetings: {
    id: string;
    title: string;
    startsAt: string;
    durationMin: number;
    conversationId: string;
    where: string | null;
  }[];
  topPosters: (Person & { posts: number })[];
};

const card =
  "dm-card rounded-2xl border border-[#EAECF0] bg-white p-4 dark:border-white/[0.07] dark:bg-[#13151A]";
const heading =
  "flex items-center gap-2 text-[13px] font-semibold text-[#20232B] dark:text-[#F4F6FA]";

function meetingWhen(iso: string, durationMin: number) {
  const start = new Date(iso);
  const now = Date.now();
  if (start.getTime() <= now && start.getTime() + durationMin * 60_000 > now) return "Happening now";
  const day = isToday(start) ? "Today" : isTomorrow(start) ? "Tomorrow" : format(start, "EEE d MMM");
  return `${day} · ${format(start, "h:mm a")}`;
}

/** Right-hand column of the social feed: only widgets backed by real data. */
export function FeedSidebar({
  me,
  users,
  data,
  onCreate,
  onCreateWithPhoto,
}: {
  me: Person;
  users: Person[];
  data: FeedSidebarData;
  onCreate: () => void;
  onCreateWithPhoto: () => void;
}) {
  const { onlineUserIds, openDirect, setBubbleConversationId, setBubbleOpen } = useChat();

  const online = useMemo(
    () => users.filter((u) => u.id !== me.id && onlineUserIds.has(u.id)),
    [users, me.id, onlineUserIds],
  );

  async function message(userId: string) {
    const dm = await openDirect(userId);
    if (!dm) return;
    setBubbleConversationId(dm.id);
    setBubbleOpen(true);
  }

  return (
    <div className="space-y-4">
      {/* Quick post */}
      <section className={card} aria-label="Create a post">
        <div className="flex items-center gap-3">
          <UserAvatar name={me.name} avatarUrl={me.avatarUrl} seed={me.id} size="lg" className="h-9 w-9" />
          <button
            type="button"
            onClick={onCreate}
            className="dm-well flex-1 truncate rounded-full border border-[#E2E6EE] bg-[#F7F8FA] px-4 py-2 text-left text-[13px] text-[#737987] transition-colors hover:border-[#B55E27]/40 dark:border-white/[0.08] dark:bg-[#0F1014] dark:text-[#8B919E] dark:hover:border-[#E29763]/40"
          >
            Share something, {me.name.split(" ")[0]}…
          </button>
        </div>
        <button
          type="button"
          onClick={onCreateWithPhoto}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl py-1.5 text-[12.5px] font-medium text-[#525866] transition-colors hover:bg-[#F3F4F6] dark:text-[#A8B0BE] dark:hover:bg-white/[0.05]"
        >
          <ImagePlus className="h-4 w-4 text-[#16A34A]" />
          Photo or GIF
        </button>
      </section>

      {/* Online now: a single short line when nobody else is online. */}
      {online.length === 0 ? (
        <p className="flex items-center gap-2 rounded-2xl px-4 py-2.5 text-[12.5px] text-[#737987] dark:text-[#8B919E]">
          <span className="h-2 w-2 shrink-0 rounded-full bg-[#C4C8D0] dark:bg-[#3A3E47]" />
          No one else is online right now
        </p>
      ) : (
        <section className={card}>
          <h2 className={heading}>
            <Users className="h-4 w-4 text-[#B55E27] dark:text-[#E29763]" />
            Online now
            <span className="ml-auto text-[11.5px] font-medium text-[#9CA3AF]">{online.length}</span>
          </h2>
          <ul className="mt-2 -mx-1.5 space-y-0.5">
            {online.slice(0, 8).map((person) => (
              <li key={person.id}>
                <button
                  type="button"
                  onClick={() => void message(person.id)}
                  title={`Message ${person.name}`}
                  className="flex w-full items-center gap-2.5 rounded-xl px-1.5 py-1.5 text-left transition-colors hover:bg-[#F3F4F6] dark:hover:bg-white/[0.05]"
                >
                  <span className="relative shrink-0">
                    <UserAvatar name={person.name} avatarUrl={person.avatarUrl} seed={person.id} className="h-7 w-7" />
                    <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#22C55E] dark:border-[#13151A]" />
                  </span>
                  <span className="truncate text-[13px] text-[#20232B] dark:text-[#E6E8EE]">{person.name}</span>
                </button>
              </li>
            ))}
            {online.length > 8 && (
              <li className="px-1.5 pt-1 text-[12px] text-[#9CA3AF]">+{online.length - 8} more online</li>
            )}
          </ul>
        </section>
      )}

      {/* Upcoming meetings (only when there are some) */}
      {data.upcomingMeetings.length > 0 && (
        <section className={card}>
          <h2 className={heading}>
            <CalendarClock className="h-4 w-4 text-[#B55E27] dark:text-[#E29763]" />
            Your upcoming meetings
          </h2>
          <ul className="mt-2 -mx-1.5 space-y-0.5">
            {data.upcomingMeetings.map((m) => {
              const when = meetingWhen(m.startsAt, m.durationMin);
              return (
                <li key={m.id}>
                  <Link
                    href={`/chat?c=${m.conversationId}`}
                    className="block rounded-xl px-1.5 py-1.5 transition-colors hover:bg-[#F3F4F6] dark:hover:bg-white/[0.05]"
                  >
                    <p className="truncate text-[13px] font-medium text-[#20232B] dark:text-[#E6E8EE]">{m.title}</p>
                    <p
                      className={cn(
                        "truncate text-[11.5px]",
                        when === "Happening now"
                          ? "font-semibold text-[#B55E27] dark:text-[#E29763]"
                          : "text-[#737987] dark:text-[#8B919E]",
                      )}
                    >
                      {when}
                      {m.where ? ` · ${m.where}` : ""}
                    </p>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Top posters this week (only when someone posted) */}
      {data.topPosters.length > 0 && (
        <section className={card}>
          <h2 className={heading}>
            <Trophy className="h-4 w-4 text-[#B55E27] dark:text-[#E29763]" />
            Top posters this week
          </h2>
          <ol className="mt-2 space-y-2">
            {data.topPosters.map((person, i) => (
              <li key={person.id} className="flex items-center gap-2.5">
                <span className="w-3 text-center text-[11.5px] font-semibold tabular-nums text-[#9CA3AF]">{i + 1}</span>
                <UserAvatar name={person.name} avatarUrl={person.avatarUrl} seed={person.id} className="h-7 w-7" />
                <span className="min-w-0 flex-1 truncate text-[13px] text-[#20232B] dark:text-[#E6E8EE]">
                  {person.name}
                </span>
                <span className="shrink-0 text-[11.5px] tabular-nums text-[#737987] dark:text-[#8B919E]">
                  {person.posts} {person.posts === 1 ? "post" : "posts"}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}

