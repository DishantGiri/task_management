"use client";

import { useRef, useState } from "react";
import { Loader2, Upload, X } from "@/components/icons";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { GROUP_DICEBEAR_AVATARS } from "@/lib/avatar";

export function GroupAvatarPicker({
  value,
  onChange,
  disabled = false,
  compact = false,
}: {
  value: string | null;
  onChange: (nextUrl: string | null) => void | Promise<void>;
  disabled?: boolean;
  compact?: boolean;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const dragDepthRef = useRef(0);

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Please choose an image under 5 MB.");
      return;
    }
    setUploading(true);
    try {
      const form = new FormData();
      form.set("file", file);
      const res = await fetch("/api/chat/avatars", {
        method: "POST",
        body: form,
      });
      const json = (await res.json().catch(() => ({}))) as {
        url?: string;
        error?: string;
      };
      if (!res.ok || !json.url) {
        toast.error(json.error || "Could not upload group image.");
        return;
      }
      await onChange(json.url);
    } catch {
      toast.error("Upload failed. Please try again.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <div
      className={cn(
        "space-y-2.5 rounded-xl transition-all",
        dragActive &&
          "p-2 -m-2 bg-[#FBF2EC]/50 ring-2 ring-dashed ring-[#B55E27] dark:bg-[#E29763]/10 dark:ring-[#E29763]"
      )}
      onDragEnter={(e) => {
        if (disabled || uploading || !e.dataTransfer?.types?.includes("Files"))
          return;
        e.preventDefault();
        e.stopPropagation();
        dragDepthRef.current += 1;
        setDragActive(true);
      }}
      onDragOver={(e) => {
        if (disabled || uploading || !e.dataTransfer?.types?.includes("Files"))
          return;
        e.preventDefault();
        e.stopPropagation();
        e.dataTransfer.dropEffect = "copy";
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        e.stopPropagation();
        dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
        if (dragDepthRef.current === 0) setDragActive(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        dragDepthRef.current = 0;
        setDragActive(false);
        if (disabled || uploading) return;
        const file = e.dataTransfer?.files?.[0];
        if (file) void handleFileChange(file);
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11.5px] font-medium text-[#737987] dark:text-[#8E95A4]">
          Group photo
        </span>
        <div className="flex items-center gap-1.5">
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            className="sr-only"
            aria-label="Upload group avatar"
            disabled={disabled || uploading}
            onChange={(e) => void handleFileChange(e.target.files?.[0])}
          />
          <button
            type="button"
            disabled={disabled || uploading}
            onClick={() => fileRef.current?.click()}
            className="inline-flex h-7 items-center gap-1.5 rounded-full border border-[#D5DCE6] bg-white px-2.5 text-[11.5px] font-medium text-[#20232B] transition-colors hover:border-[#B55E27]/50 hover:text-[#B55E27] disabled:opacity-50 dark:border-white/[0.10] dark:bg-white/[0.04] dark:text-[#E6E8EE] dark:hover:border-[#E29763]/50 dark:hover:text-[#F0B489]"
          >
            {uploading ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <Upload className="h-3 w-3" />
            )}
            {uploading ? "Uploading…" : "Upload"}
          </button>
          {value && (
            <button
              type="button"
              disabled={disabled || uploading}
              onClick={() => void onChange(null)}
              className="inline-flex h-7 items-center gap-1 rounded-full px-2 text-[11.5px] font-medium text-[#737987] transition-colors hover:bg-[#F3F4F6] hover:text-[#20232B] disabled:opacity-50 dark:text-[#8E95A4] dark:hover:bg-white/[0.06] dark:hover:text-white"
            >
              <X className="h-3 w-3" />
              Remove
            </button>
          )}
        </div>
      </div>

      {/* 10 curated nameless preset avatars */}
      <div
        className={cn(
          "grid gap-2",
          compact ? "grid-cols-5" : "grid-cols-5 sm:grid-cols-10"
        )}
      >
        {GROUP_DICEBEAR_AVATARS.map((preset, idx) => {
          const selected = value === preset.url;
          return (
            <button
              key={preset.id}
              type="button"
              disabled={disabled || uploading}
              aria-label={`Select group avatar preset ${idx + 1}`}
              aria-pressed={selected}
              onClick={() => void onChange(selected ? null : preset.url)}
              className={cn(
                "group relative aspect-square w-full overflow-hidden rounded-[12px] p-0.5 transition-all duration-150 focus:outline-none disabled:opacity-50",
                selected
                  ? "ring-2 ring-[#B55E27] scale-105 shadow-[0_4px_12px_-4px_rgba(181,94,39,0.5)] dark:ring-[#E29763]"
                  : "ring-1 ring-[#D5DCE6] hover:ring-[#B55E27]/60 hover:scale-105 dark:ring-white/[0.10] dark:hover:ring-[#E29763]/60"
              )}
            >
              <img
                src={preset.url}
                alt=""
                loading="lazy"
                className="h-full w-full rounded-[10px] object-cover bg-[#F3F4F6] dark:bg-[#191B21]"
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}
