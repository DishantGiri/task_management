"use client";

import { useEffect, useState } from "react";
import {
  Bell,
  BellOff,
  CalendarClock,
  Crown,
  ExternalLink,
  Hand,
  LogOut,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Pin,
  PinOff,
  ShieldCheck,
  Trash2,
  Upload,
  UserMinus,
  UserPlus,
  Video,
  X,
} from "@/components/icons";
import { cn } from "@/lib/utils";
import { useChat } from "@/components/chat/chat-provider";
import {
  ConversationAvatar,
  PersonAvatar,
  messagePreview,
  conversationTitle,
  otherMembers,
} from "@/components/chat/chat-utils";
import { GROUP_SWATCHES, PeoplePicker } from "@/components/chat/new-chat-dialog";
import { GroupAvatarPicker } from "@/components/chat/group-avatar-picker";
import { PokeButton } from "@/components/chat/poke-button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ChatConversationDTO, ChatMeetingDTO } from "@/lib/chat/types";

export function ConversationDetails({
  conversation: conv,
  onClose,
  onOpenConversation,
}: {
  conversation: ChatConversationDTO;
  onClose?: () => void;
  onOpenConversation: (id: string) => void;
}) {
  const {
    me,
    onlineUserIds,
    updateConversation,
    leaveConversation,
    deleteConversation,
    openDirect,
    poke,
    pins,
    setConversationPinned,
    focusMessage,
  } = useChat();
  const pinned = pins[conv.id] ?? [];
  const [editing, setEditing] = useState(false);
  const [avatarPickerOpen, setAvatarPickerOpen] = useState(false);
  const [savingAvatar, setSavingAvatar] = useState(false);
  const [name, setName] = useState(conv.name ?? "");
  const [description, setDescription] = useState(conv.description ?? "");
  const [adding, setAdding] = useState(false);
  const [toAdd, setToAdd] = useState<string[]>([]);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setEditing(false);
    setAvatarPickerOpen(false);
    setAdding(false);
    setToAdd([]);
    setConfirmLeave(false);
    setConfirmDelete(false);
  }, [conv.id]);

  useEffect(() => {
    if (!editing) {
      setName(conv.name ?? "");
      setDescription(conv.description ?? "");
    }
  }, [conv.description, conv.name, editing]);

  const isGroup = conv.type === "GROUP";
  const isAdmin = conv.myRole === "ADMIN";
  const other = !isGroup ? otherMembers(conv, me.id)[0] : null;
  const members = [...conv.members].sort((a, b) => {
    if (a.userId === me.id) return -1;
    if (b.userId === me.id) return 1;
    if (a.role !== b.role) return a.role === "ADMIN" ? -1 : 1;
    return a.user.name.localeCompare(b.user.name);
  });

  const saveDetails = async () => {
    if (!name.trim()) return;
    const ok = await updateConversation(conv.id, {
      name: name.trim(),
      description: description.trim() || null,
    });
    if (ok) setEditing(false);
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-[#EAECF0] px-4 dark:border-white/[0.06]">
        <span className="text-[13.5px] font-semibold text-[#20232B] dark:text-[#F4F6FA]">
          {isGroup ? "Group details" : "Conversation details"}
        </span>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close details"
            className="rounded-full p-1.5 text-[#737987] hover:bg-[#F3F4F6] hover:text-[#20232B] dark:hover:bg-white/[0.06] dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {/* Identity */}
        <div className="flex flex-col items-center px-5 pb-5 pt-6 text-center">
          {isGroup ? (
            <button
              type="button"
              onClick={() => setAvatarPickerOpen((v) => !v)}
              aria-label="Change group photo"
              title="Change group photo"
              className="group relative rounded-[16px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B55E27]/60"
            >
              <ConversationAvatar conv={conv} meId={me.id} size="lg" />
              <span className="absolute inset-0 flex items-center justify-center rounded-[14px] bg-black/50 text-white opacity-0 transition-opacity group-hover:opacity-100">
                <Upload className="h-4 w-4" />
              </span>
            </button>
          ) : (
            <ConversationAvatar
              conv={conv}
              meId={me.id}
              size="lg"
              online={other ? onlineUserIds.has(other.id) : undefined}
            />
          )}

          {isGroup && avatarPickerOpen && (
            <div className="mt-4 w-full rounded-2xl border border-[#EAECF0] bg-[#F7F8FA]/80 p-3 text-left dark:border-white/[0.07] dark:bg-white/[0.025]">
              <GroupAvatarPicker
                compact
                value={conv.avatarUrl}
                disabled={savingAvatar}
                onChange={async (nextUrl) => {
                  setSavingAvatar(true);
                  try {
                    await updateConversation(conv.id, { avatarUrl: nextUrl });
                  } finally {
                    setSavingAvatar(false);
                  }
                }}
              />
            </div>
          )}
          {editing ? (
            <div className="mt-4 w-full space-y-2 text-left">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={120}
                aria-label="Group name"
                className="dm-well h-9 w-full rounded-full border border-[#E2E6EE] bg-white px-3.5 text-[13px] text-[#20232B] focus:border-[#B55E27] focus:outline-none dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-[#E6E8EE]"
              />
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={500}
                rows={3}
                placeholder="Description"
                aria-label="Group description"
                className="dm-well w-full resize-none rounded-2xl border border-[#E2E6EE] bg-white px-3.5 py-2 text-[12.5px] text-[#20232B] focus:border-[#B55E27] focus:outline-none dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-[#E6E8EE]"
              />
              {!avatarPickerOpen && (
                <div className="pt-1">
                  <GroupAvatarPicker
                    compact
                    value={conv.avatarUrl}
                    disabled={savingAvatar}
                    onChange={async (nextUrl) => {
                      setSavingAvatar(true);
                      try {
                        await updateConversation(conv.id, { avatarUrl: nextUrl });
                      } finally {
                        setSavingAvatar(false);
                      }
                    }}
                  />
                </div>
              )}
              {!conv.avatarUrl && (
                <div className="flex items-center gap-1.5 pt-1">
                  {GROUP_SWATCHES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={`Use color ${c}`}
                      onClick={() => updateConversation(conv.id, { color: c })}
                      className={cn(
                        "h-4 w-4 rounded-full transition-transform hover:scale-110",
                        conv.color === c && "ring-2 ring-offset-2 ring-offset-white dark:ring-offset-[#13151A]"
                      )}
                      style={{ backgroundColor: c, ["--tw-ring-color" as string]: c }}
                    />
                  ))}
                </div>
              )}
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="rounded-full px-3 py-1 text-[12px] text-[#525866] hover:bg-[#F3F4F6] dark:text-[#AEB4C0] dark:hover:bg-white/[0.06]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={saveDetails}
                  disabled={!name.trim()}
                  className="rounded-full bg-[#B55E27] px-3.5 py-1 text-[12px] font-medium text-white hover:bg-[#9E4F1E] disabled:opacity-50 dark:bg-[#E29763] dark:text-[#1A120C]"
                >
                  Save
                </button>
              </div>
            </div>
          ) : (
            <>
              <p className="mt-3 flex items-center gap-1.5 text-[15px] font-semibold text-[#20232B] dark:text-[#F4F6FA]">
                {conversationTitle(conv, me.id)}
                {isGroup && (
                  <button
                    type="button"
                    onClick={() => setEditing(true)}
                    aria-label="Edit group details"
                    className="rounded-full p-1 text-[#9CA3AF] hover:bg-[#F3F4F6] hover:text-[#20232B] dark:hover:bg-white/[0.06] dark:hover:text-white"
                  >
                    <Pencil className="h-3 w-3" />
                  </button>
                )}
              </p>
              <p className="mt-0.5 text-[12.5px] text-[#6B7280] dark:text-[#8B919E]">
                {isGroup
                  ? conv.description || `${conv.members.length} members`
                  : [other?.designation, onlineUserIds.has(other?.id ?? "") ? "Online" : "Offline"]
                      .filter(Boolean)
                      .join(" · ")}
              </p>
            </>
          )}
        </div>

        {/* Quick actions */}
        <div className="mx-4 mb-4 grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => updateConversation(conv.id, { muted: !conv.isMuted })}
            className="dm-well flex flex-col items-center gap-1 rounded-2xl border border-[#EAECF0] bg-[#F9FAFB] py-2.5 text-[11.5px] font-medium text-[#525866] transition-colors hover:bg-[#F3F4F6] dark:border-white/[0.06] dark:bg-white/[0.025] dark:text-[#AEB4C0] dark:hover:bg-white/[0.05]"
          >
            {conv.isMuted ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
            {conv.isMuted ? "Unmute" : "Mute"}
          </button>
          {isGroup ? (
            <button
              type="button"
              onClick={() => setAdding((v) => !v)}
              className="dm-well flex flex-col items-center gap-1 rounded-2xl border border-[#EAECF0] bg-[#F9FAFB] py-2.5 text-[11.5px] font-medium text-[#525866] transition-colors hover:bg-[#F3F4F6] dark:border-white/[0.06] dark:bg-white/[0.025] dark:text-[#AEB4C0] dark:hover:bg-white/[0.05]"
            >
              <UserPlus className="h-4 w-4" />
              Add people
            </button>
          ) : null}
          {isGroup ? (
            <PokeButton
              conversationId={conv.id}
              name={conv.name ?? "the group"}
              variant="tile"
            />
          ) : (
            <>
            {other && <PokeButton userId={other.id} name={other.name} variant="tile" />}
            <a
              href="/team"
              className="dm-well flex flex-col items-center gap-1 rounded-2xl border border-[#EAECF0] bg-[#F9FAFB] py-2.5 text-[11.5px] font-medium text-[#525866] transition-colors hover:bg-[#F3F4F6] dark:border-white/[0.06] dark:bg-white/[0.025] dark:text-[#AEB4C0] dark:hover:bg-white/[0.05]"
            >
              <ShieldCheck className="h-4 w-4" />
              Team
            </a>
            </>
          )}
        </div>

        {adding && isGroup && (
          <div className="mx-4 mb-4 rounded-2xl border border-[#EAECF0] p-3 dark:border-white/[0.06]">
            <PeoplePicker
              multi
              selected={toAdd}
              exclude={conv.members.map((m) => m.userId).concat(me.id)}
              maxHeight={220}
              onToggle={(u) =>
                setToAdd((s) => (s.includes(u.id) ? s.filter((x) => x !== u.id) : [...s, u.id]))
              }
            />
            <div className="mt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setAdding(false);
                  setToAdd([]);
                }}
                className="rounded-full px-3 py-1 text-[12px] text-[#525866] hover:bg-[#F3F4F6] dark:text-[#AEB4C0] dark:hover:bg-white/[0.06]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!toAdd.length}
                onClick={async () => {
                  const ok = await updateConversation(conv.id, { addMemberIds: toAdd });
                  if (ok) {
                    setAdding(false);
                    setToAdd([]);
                  }
                }}
                className="rounded-full bg-[#B55E27] px-3.5 py-1 text-[12px] font-medium text-white hover:bg-[#9E4F1E] disabled:opacity-50 dark:bg-[#E29763] dark:text-[#1A120C]"
              >
                Add {toAdd.length || ""}
              </button>
            </div>
          </div>
        )}

        {/* Pin conversation */}
        <div className="mx-4 mb-4">
          <button
            type="button"
            onClick={() => void setConversationPinned(conv.id, !conv.pinnedAt)}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[12.5px] font-medium text-[#525866] transition-colors hover:bg-[#F5F6F8] dark:text-[#AEB4C0] dark:hover:bg-white/[0.04]"
          >
            {conv.pinnedAt ? (
              <PinOff className="h-3.5 w-3.5" />
            ) : (
              <Pin className="h-3.5 w-3.5" />
            )}
            {conv.pinnedAt ? "Unpin from top of chat list" : "Pin to top of chat list"}
          </button>
        </div>

        <UpcomingMeetings conversationId={conv.id} />

        {pinned.length > 0 && (
          <div className="px-2 pb-4">
            <p className="px-3 pb-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
              Pinned messages · {pinned.length}
            </p>
            <ul className="space-y-0.5">
              {pinned.slice(0, 5).map((m) => (
                <li key={m.id}>
                  <button
                    type="button"
                    onClick={() => focusMessage(conv.id, m.id)}
                    className="flex w-full items-start gap-2 rounded-xl px-3 py-1.5 text-left hover:bg-[#F5F6F8] dark:hover:bg-white/[0.035]"
                  >
                    <Pin className="mt-0.5 h-3 w-3 shrink-0 rotate-45 text-[#B55E27] dark:text-[#E29763]" />
                    <span className="min-w-0 text-[12.5px]">
                      <span className="font-medium text-[#20232B] dark:text-[#E6E8EE]">
                        {m.sender.name.split(" ")[0]}:
                      </span>{" "}
                      <span className="text-[#6B7280] dark:text-[#8B919E]">
                        {messagePreview(m, 90)}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Members */}
        {isGroup && (
          <div className="px-2 pb-4">
            <p className="px-3 pb-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
              Members · {conv.members.length}
            </p>
            <ul className="space-y-0.5">
              {members.map((m) => {
                const isMe = m.userId === me.id;
                return (
                  <li
                    key={m.userId}
                    className="group flex items-center gap-2.5 rounded-2xl px-2.5 py-1.5 hover:bg-[#F5F6F8] dark:hover:bg-white/[0.035]"
                  >
                    <PersonAvatar user={m.user} size="sm" online={onlineUserIds.has(m.userId)} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 truncate text-[13px] font-medium text-[#20232B] dark:text-[#E6E8EE]">
                        {m.user.name}
                        {isMe && <span className="font-normal text-[#9CA3AF]">(you)</span>}
                      </span>
                      <span className="block truncate text-[11.5px] text-[#8B919E]">
                        {m.user.designation || "Member"}
                      </span>
                    </span>
                    {m.role === "ADMIN" && (
                      <span className="flex items-center gap-1 rounded-full bg-[#FBF2EC] px-2 py-0.5 text-[10.5px] font-medium text-[#9E4F1E] dark:bg-[#2A1E17] dark:text-[#F0B489]">
                        <Crown className="h-2.5 w-2.5" /> Admin
                      </span>
                    )}
                    {!isMe && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button
                            type="button"
                            aria-label={`Actions for ${m.user.name}`}
                            className="rounded-full p-1 text-[#9CA3AF] opacity-0 transition-opacity hover:bg-[#EAECF0] hover:text-[#20232B] focus:opacity-100 group-hover:opacity-100 dark:hover:bg-white/[0.08] dark:hover:text-white"
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-48">
                          <DropdownMenuItem
                            onClick={async () => {
                              const dm = await openDirect(m.userId);
                              if (dm) onOpenConversation(dm.id);
                            }}
                          >
                            <MessageCircle className="h-3.5 w-3.5" /> Message privately
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => void poke(m.userId, m.user.name)}>
                            <Hand className="h-3.5 w-3.5" /> Buzz {m.user.name.split(" ")[0]}
                          </DropdownMenuItem>
                          {isAdmin && m.role !== "ADMIN" && (
                            <DropdownMenuItem
                              onClick={() =>
                                updateConversation(conv.id, { promoteMemberId: m.userId })
                              }
                            >
                              <Crown className="h-3.5 w-3.5" /> Make admin
                            </DropdownMenuItem>
                          )}
                          {isAdmin && (
                            <>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                className="text-red-600 focus:text-red-600 dark:text-red-400"
                                onClick={() =>
                                  updateConversation(conv.id, { removeMemberId: m.userId })
                                }
                              >
                                <UserMinus className="h-3.5 w-3.5" /> Remove from group
                              </DropdownMenuItem>
                            </>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>

      <div className="shrink-0 space-y-1.5 border-t border-[#EAECF0] p-3 dark:border-white/[0.06]">
        {isGroup && (
          <button
            type="button"
            onClick={async () => {
              if (!confirmLeave) {
                setConfirmLeave(true);
                setConfirmDelete(false);
                return;
              }
              await leaveConversation(conv.id);
            }}
            onBlur={() => setConfirmLeave(false)}
            className={cn(
              "flex w-full items-center justify-center gap-2 rounded-full py-2 text-[12.5px] font-medium transition-colors",
              confirmLeave
                ? "bg-red-600 text-white hover:bg-red-700"
                : "text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
            )}
          >
            <LogOut className="h-3.5 w-3.5" />
            {confirmLeave ? "Click again to leave" : "Leave group"}
          </button>
        )}
        {(!isGroup || isAdmin) && (
          <button
            type="button"
            disabled={deleting}
            onClick={async () => {
              if (!confirmDelete) {
                setConfirmDelete(true);
                setConfirmLeave(false);
                return;
              }
              setDeleting(true);
              await deleteConversation(conv.id);
              setDeleting(false);
              setConfirmDelete(false);
            }}
            onBlur={() => setConfirmDelete(false)}
            className={cn(
              "flex w-full items-center justify-center gap-2 rounded-full py-2 text-[12.5px] font-medium transition-colors disabled:opacity-50",
              confirmDelete
                ? "bg-red-600 text-white hover:bg-red-700"
                : "text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
            )}
          >
            <Trash2 className="h-3.5 w-3.5" />
            {deleting
              ? "Deleting..."
              : confirmDelete
                ? "Click again to delete permanently"
                : isGroup
                  ? "Delete group"
                  : "Delete conversation"}
          </button>
        )}
      </div>
    </div>
  );
}

function UpcomingMeetings({ conversationId }: { conversationId: string }) {
  const [meetings, setMeetings] = useState<ChatMeetingDTO[] | null>(null);
  const { threads, activeCalls, joinCall } = useChat();
  // Refetch when new messages (e.g. a meeting card, RSVP or cancel) land in this thread.
  const version = threads[conversationId]?.items.length ?? 0;

  useEffect(() => {
    let alive = true;
    fetch(`/api/chat/conversations/${conversationId}/meetings`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { data: [] }))
      .then((j) => alive && setMeetings(j.data ?? []))
      .catch(() => alive && setMeetings([]));
    return () => {
      alive = false;
    };
  }, [conversationId, version]);

  if (!meetings?.length) return null;
  return (
    <div className="px-2 pb-4">
      <p className="px-3 pb-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
        Upcoming meetings
      </p>
      <ul className="space-y-0.5">
        {meetings.map((m) => {
          const start = new Date(m.startsAt);
          const live = Date.now() >= start.getTime();
          const liveRoom = activeCalls[`meeting:${m.id}`];
          const liveCount = liveRoom?.participants.length ?? 0;
          return (
            <li
              key={m.id}
              className="flex items-center gap-2.5 rounded-xl px-3 py-1.5 hover:bg-[#F5F6F8] dark:hover:bg-white/[0.035]"
            >
              <CalendarClock
                className={cn(
                  "h-3.5 w-3.5 shrink-0",
                  live || liveCount > 0
                    ? "text-[#B55E27] dark:text-[#E29763]"
                    : "text-[#9CA3AF]"
                )}
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12.5px] font-medium text-[#20232B] dark:text-[#E6E8EE]">
                  {m.title}
                </span>
                <span className="block text-[11px] text-[#8B919E]">
                  {liveCount > 0
                    ? `${liveCount} in call now`
                    : live
                    ? "Happening now"
                    : start.toLocaleString(undefined, {
                        weekday: "short",
                        month: "short",
                        day: "numeric",
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                </span>
              </span>
              <div className="flex shrink-0 items-center gap-1">
                {m.link ? (
                  <a
                    href={m.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Join ${m.title}`}
                    title="Open meeting link"
                    className="rounded-full p-1.5 text-[#B55E27] hover:bg-[#FBF2EC] dark:text-[#E29763] dark:hover:bg-[#2A1E17]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      joinCall({
                        roomId: `meeting:${m.id}`,
                        conversationId: m.conversationId,
                        meetingId: m.id,
                        title: m.title,
                        initialVideo: true,
                      })
                    }
                    aria-label={`Join video call for ${m.title}`}
                    title="Join Taskquay video call"
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full p-1.5 transition-colors",
                      liveCount > 0
                        ? "bg-emerald-500/15 px-2 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-500/25 dark:text-emerald-300"
                        : "text-[#B55E27] hover:bg-[#FBF2EC] dark:text-[#E29763] dark:hover:bg-[#2A1E17]"
                    )}
                  >
                    <Video className="h-3.5 w-3.5" />
                    {liveCount > 0 && <span>Join</span>}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
