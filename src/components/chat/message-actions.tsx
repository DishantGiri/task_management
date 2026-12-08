"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { EmojiStyle, Theme, type EmojiClickData } from "emoji-picker-react";
import {
  Copy,
  Loader2,
  MailOpen,
  MoreHorizontal,
  Pencil,
  Pin,
  PinOff,
  SmilePlus,
  Trash2,
} from "@/components/icons";
import { cn } from "@/lib/utils";
import { useTheme } from "@/components/shared/theme-provider";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

const EmojiPicker = dynamic(() => import("emoji-picker-react"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[360px] w-[320px] items-center justify-center">
      <Loader2 className="h-5 w-5 animate-spin text-[#B55E27] dark:text-[#E29763]" />
    </div>
  ),
});

const toolbarButton =
  "flex h-7 w-7 items-center justify-center rounded-full text-[#737987] transition-colors hover:bg-[#F3F4F6] hover:text-[#20232B] data-[state=open]:bg-[#F3F4F6] data-[state=open]:text-[#20232B] dark:text-[#8B919E] dark:hover:bg-white/[0.06] dark:hover:text-[#ECEEF2] dark:data-[state=open]:bg-white/[0.06] dark:data-[state=open]:text-[#ECEEF2]";

/** Opens the quick-reaction bar (with the full picker behind "+"). */
export function ReactionPickerButton({
  onPick,
  onOpenChange,
}: {
  onPick: (emoji: string) => void;
  onOpenChange?: (open: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const { resolvedTheme } = useTheme();
  const set = (v: boolean) => {
    setOpen(v);
    onOpenChange?.(v);
  };
  return (
    <Popover open={open} onOpenChange={set}>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <button type="button" aria-label="Add reaction" className={toolbarButton}>
              <SmilePlus className="h-3.5 w-3.5" />
            </button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent className="text-[12px]">Add reaction</TooltipContent>
      </Tooltip>
      <PopoverContent
        side="top"
        align="center"
        className="w-auto border-0 bg-transparent p-0 shadow-none"
      >
        <EmojiPicker
          open={open}
          reactionsDefaultOpen
          theme={resolvedTheme === "dark" ? Theme.DARK : Theme.LIGHT}
          emojiStyle={EmojiStyle.NATIVE}
          lazyLoadEmojis
          width={320}
          height={360}
          previewConfig={{ showPreview: false }}
          onReactionClick={(d: EmojiClickData) => {
            onPick(d.emoji);
            set(false);
          }}
          onEmojiClick={(d: EmojiClickData) => {
            onPick(d.emoji);
            set(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

export function MessageMoreMenu({
  pinned,
  canEdit,
  canDelete,
  canCopy,
  canMarkUnread,
  onPin,
  onMarkUnread,
  onCopy,
  onEdit,
  onDelete,
  onOpenChange,
}: {
  pinned: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canCopy: boolean;
  canMarkUnread: boolean;
  onPin: () => void;
  onMarkUnread: () => void;
  onCopy: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onOpenChange?: (open: boolean) => void;
}) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  return (
    <DropdownMenu
      onOpenChange={(v) => {
        if (!v) setConfirmDelete(false);
        onOpenChange?.(v);
      }}
    >
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <button type="button" aria-label="More actions" className={toolbarButton}>
              <MoreHorizontal className="h-3.5 w-3.5" />
            </button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent className="text-[12px]">More</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuItem onClick={onPin}>
          {pinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
          {pinned ? "Unpin message" : "Pin message"}
        </DropdownMenuItem>
        {canMarkUnread && (
          <DropdownMenuItem onClick={onMarkUnread}>
            <MailOpen className="h-3.5 w-3.5" />
            Mark unread from here
          </DropdownMenuItem>
        )}
        {canCopy && (
          <DropdownMenuItem onClick={onCopy}>
            <Copy className="h-3.5 w-3.5" />
            Copy text
          </DropdownMenuItem>
        )}
        {canEdit && (
          <DropdownMenuItem onClick={onEdit}>
            <Pencil className="h-3.5 w-3.5" />
            Edit message
          </DropdownMenuItem>
        )}
        {canDelete && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={(e) => {
                if (!confirmDelete) {
                  e.preventDefault();
                  setConfirmDelete(true);
                  return;
                }
                onDelete();
              }}
              className={cn(
                "text-red-600 focus:text-red-600 dark:text-red-400",
                confirmDelete && "bg-red-50 dark:bg-red-500/10"
              )}
            >
              <Trash2 className="h-3.5 w-3.5" />
              {confirmDelete ? "Click again to delete" : "Delete message"}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
