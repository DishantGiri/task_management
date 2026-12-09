"use client";

import { forwardRef } from "react";
import type { ComponentType } from "react";
import type { KubaiIconProps } from "kubai-icons-react";
import {
  Activity as LActivity,
  Bell as LBell,
  BookmarkCheck as LBookmarkCheck,
  Building as LBuilding,
  Calendar as LCalendar,
  CalendarClock as LCalendarClock,
  ChartBar as LChartBar,
  CircleCheck as LCircleCheck,
  Clock as LClock,
  FolderOpen as LFolderOpen,
  Inbox as LInbox,
  Kanban as LKanban,
  Layers as LLayers,
  LayoutDashboard as LLayoutDashboard,
  Lightbulb as LLightbulb,
  ListChecks as LListChecks,
  Lock as LLock,
  File as LFile,
  FileArchive as LFileArchive,
  FileAudio as LFileAudio,
  FileCode as LFileCode,
  FileImage as LFileImage,
  FileSpreadsheet as LFileSpreadsheet,
  FileText as LFileText,
  FileVideo as LFileVideo,
  Megaphone as LMegaphone,
  Presentation as LPresentation,
  MessagesSquare as LMessagesSquare,
  Newspaper as LNewspaper,
  NotebookPen as LNotebookPen,
  Search as LSearch,
  Settings as LSettings,
  ShieldAlert as LShieldAlert,
  ShieldCheck as LShieldCheck,
  StickyNote as LStickyNote,
  Tag as LTag,
  TriangleAlert as LTriangleAlert,
  Trophy as LTrophy,
  UserCheck as LUserCheck,
  Users as LUsers,
  WifiOff as LWifiOff,
} from "kubai-icons-react";

function createLayeredIcon(
  Icon: ComponentType<KubaiIconProps & { ref?: React.Ref<SVGSVGElement> }>,
  displayName: string
) {
  const Wrapped = forwardRef<SVGSVGElement, KubaiIconProps>(
    function WrappedLayeredIcon(
      { variant = "color", trigger = "parent", ...props },
      ref
    ) {
      return <Icon ref={ref} variant={variant} trigger={trigger} {...props} />;
    }
  );
  Wrapped.displayName = displayName;
  return Wrapped;
}

/**
 * Signature Kubai layered animated icons (best at 20px–48px):
 * Sidebar navigation, brand emblem, dashboard KPI tiles, auth/status badges, and empty states.
 */
export const LayeredActivity = createLayeredIcon(LActivity, "LayeredActivity");
export const LayeredAlertTriangle = createLayeredIcon(
  LTriangleAlert,
  "LayeredAlertTriangle"
);
export const LayeredBell = createLayeredIcon(LBell, "LayeredBell");
export const LayeredBookmarkCheck = createLayeredIcon(
  LBookmarkCheck,
  "LayeredBookmarkCheck"
);
export const LayeredBuilding = createLayeredIcon(LBuilding, "LayeredBuilding");
export const LayeredCalendar = createLayeredIcon(LCalendar, "LayeredCalendar");
export const LayeredCalendarClock = createLayeredIcon(
  LCalendarClock,
  "LayeredCalendarClock"
);
export const LayeredChartBar = createLayeredIcon(LChartBar, "LayeredChartBar");
export const LayeredCheckCircle = createLayeredIcon(
  LCircleCheck,
  "LayeredCheckCircle"
);
export const LayeredClock = createLayeredIcon(LClock, "LayeredClock");
export const LayeredFolder = createLayeredIcon(LFolderOpen, "LayeredFolder");
export const LayeredInbox = createLayeredIcon(LInbox, "LayeredInbox");
export const LayeredKanban = createLayeredIcon(LKanban, "LayeredKanban");
export const LayeredLayers = createLayeredIcon(LLayers, "LayeredLayers");
export const LayeredLayoutDashboard = createLayeredIcon(
  LLayoutDashboard,
  "LayeredLayoutDashboard"
);
export const LayeredLightbulb = createLayeredIcon(
  LLightbulb,
  "LayeredLightbulb"
);
export const LayeredListChecks = createLayeredIcon(
  LListChecks,
  "LayeredListChecks"
);
export const LayeredLock = createLayeredIcon(LLock, "LayeredLock");
export const LayeredMegaphone = createLayeredIcon(
  LMegaphone,
  "LayeredMegaphone"
);
export const LayeredNewspaper = createLayeredIcon(
  LNewspaper,
  "LayeredNewspaper"
);
export const LayeredNotebookPen = createLayeredIcon(
  LNotebookPen,
  "LayeredNotebookPen"
);
export const LayeredSearch = createLayeredIcon(LSearch, "LayeredSearch");
export const LayeredSettings = createLayeredIcon(LSettings, "LayeredSettings");
export const LayeredShieldAlert = createLayeredIcon(
  LShieldAlert,
  "LayeredShieldAlert"
);
export const LayeredTrophy = createLayeredIcon(LTrophy, "LayeredTrophy");
export const LayeredShieldCheck = createLayeredIcon(
  LShieldCheck,
  "LayeredShieldCheck"
);
export const LayeredStickyNote = createLayeredIcon(
  LStickyNote,
  "LayeredStickyNote"
);
export const LayeredTag = createLayeredIcon(LTag, "LayeredTag");
export const LayeredUserCheck = createLayeredIcon(
  LUserCheck,
  "LayeredUserCheck"
);
export const LayeredUsers = createLayeredIcon(LUsers, "LayeredUsers");
export const LayeredMessagesSquare = createLayeredIcon(
  LMessagesSquare,
  "LayeredMessagesSquare"
);
export const LayeredWifiOff = createLayeredIcon(LWifiOff, "LayeredWifiOff");

/* File-type icons (color) for chat attachments */
export const LayeredFile = createLayeredIcon(LFile, "LayeredFile");
export const LayeredFileText = createLayeredIcon(LFileText, "LayeredFileText");
export const LayeredFileSpreadsheet = createLayeredIcon(LFileSpreadsheet, "LayeredFileSpreadsheet");
export const LayeredFileImage = createLayeredIcon(LFileImage, "LayeredFileImage");
export const LayeredFileVideo = createLayeredIcon(LFileVideo, "LayeredFileVideo");
export const LayeredFileAudio = createLayeredIcon(LFileAudio, "LayeredFileAudio");
export const LayeredFileArchive = createLayeredIcon(LFileArchive, "LayeredFileArchive");
export const LayeredFileCode = createLayeredIcon(LFileCode, "LayeredFileCode");
export const LayeredPresentation = createLayeredIcon(LPresentation, "LayeredPresentation");
