"use client";

import { useEffect, useState } from "react";
import {
  Bell,
  BellOff,
  Crown,
  Hand,
  LogOut,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  ShieldCheck,
  UserMinus,
  UserPlus,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useChat } from "@/components/chat/chat-provider";
import {
  ConversationAvatar,
  PersonAvatar,
  conversationTitle,
  otherMembers,
} from "@/components/chat/chat-utils";
import { GROUP_SWATCHES, PeoplePicker } from "@/components/chat/new-chat-dialog";
import { PokeButton } from "@/components/chat/poke-button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ChatConversationDTO } from "@/lib/chat/types";

export function ConversationDetails({
  conversation: conv,
  onClose,
  onOpenConversation,
}: {
  conversation: ChatConversationDTO;
  onClose?: () => void;
  onOpenConversation: (id: string) => void;
}) {
  const { me, onlineUserIds, updateConversation, leaveConversation, openDirect, poke } =
    useChat();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(conv.name ?? "");
  const [description, setDescription] = useState(conv.description ?? "");
  const [adding, setAdding] = useState(false);
  const [toAdd, setToAdd] = useState<string[]>([]);
  const [confirmLeave, setConfirmLeave] = useState(false);

  useEffect(() => {
    setEditing(false);
    setAdding(false);
    setToAdd([]);
    setConfirmLeave(false);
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
          <ConversationAvatar
            conv={conv}
            meId={me.id}
            size="lg"
            online={other ? onlineUserIds.has(other.id) : undefined}
          />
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
              <div className="flex items-center gap-1.5">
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
                            <Hand className="h-3.5 w-3.5" /> Poke {m.user.name.split(" ")[0]}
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

      {isGroup && (
        <div className="shrink-0 border-t border-[#EAECF0] p-3 dark:border-white/[0.06]">
          <button
            type="button"
            onClick={async () => {
              if (!confirmLeave) {
                setConfirmLeave(true);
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
        </div>
      )}
    </div>
  );
}
