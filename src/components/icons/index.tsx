"use client";

import { forwardRef } from "react";
import type { ComponentType } from "react";
import type { KubaiIconProps } from "kubai-icons-react";
import {
  Activity as KActivity,
  ArrowDown as KArrowDown,
  ArrowLeft as KArrowLeft,
  ArrowRight as KArrowRight,
  ArrowUp as KArrowUp,
  AtSign as KAtSign,
  Ban as KBan,
  Bell as KBell,
  BellOff as KBellOff,
  BellRing as KBellRing,
  Bold as KBold,
  Bookmark as KBookmark,
  BookmarkCheck as KBookmarkCheck,
  Briefcase as KBriefcase,
  Building as KBuilding,
  Calendar as KCalendar,
  CalendarClock as KCalendarClock,
  CalendarDays as KCalendarDays,
  ChartArea as KChartArea,
  ChartBar as KChartBar,
  ChartColumnIncreasing as KChartColumnIncreasing,
  ChartGantt as KChartGantt,
  Check as KCheck,
  Checkbox as KCheckbox,
  CheckCheck as KCheckCheck,
  ChevronDown as KChevronDown,
  ChevronLeft as KChevronLeft,
  ChevronRight as KChevronRight,
  Circle as KCircle,
  CircleAlert as KCircleAlert,
  CircleCheck as KCircleCheck,
  Clock as KClock,
  Code as KCode,
  Columns as KColumns,
  CornerDownRight as KCornerDownRight,
  Download as KDownload,
  ExternalLink as KExternalLink,
  Eye as KEye,
  FileText as KFileText,
  Filter as KFilter,
  Flag as KFlag,
  Flame as KFlame,
  FolderKanban as KFolderKanban,
  GitBranch as KGitBranch,
  Grid as KGrid,
  GripVertical as KGripVertical,
  Hash as KHash,
  Heading1 as KHeading1,
  Heading2 as KHeading2,
  Heading3 as KHeading3,
  Highlighter as KHighlighter,
  Image as KImage,
  Inbox as KInbox,
  Italic as KItalic,
  Kanban as KKanban,
  KeyRound as KKeyRound,
  Layers as KLayers,
  LayoutDashboard as KLayoutDashboard,
  LayoutGrid as KLayoutGrid,
  Lightbulb as KLightbulb,
  Link as KLink,
  Link2 as KLink2,
  List as KList,
  ListChecks as KListChecks,
  ListOrdered as KListOrdered,
  ListTodo as KListTodo,
  LoaderCircle as KLoaderCircle,
  Lock as KLock,
  LogOut as KLogOut,
  Megaphone as KMegaphone,
  Menu as KMenu,
  MessageSquare as KMessageSquare,
  Minus as KMinus,
  Monitor as KMonitor,
  Moon as KMoon,
  MoreHorizontal as KMoreHorizontal,
  NotebookPen as KNotebookPen,
  Paperclip as KPaperclip,
  Pencil as KPencil,
  Pin as KPin,
  Plus as KPlus,
  Power as KPower,
  Quote as KQuote,
  Redo as KRedo,
  RotateCcw as KRotateCcw,
  RotateCw as KRotateCw,
  Search as KSearch,
  Send as KSend,
  Settings as KSettings,
  Share2 as KShare2,
  ShieldAlert as KShieldAlert,
  ShieldCheck as KShieldCheck,
  Sliders as KSliders,
  SquareCode as KSquareCode,
  StickyNote as KStickyNote,
  Strikethrough as KStrikethrough,
  Sun as KSun,
  Table as KTable,
  Tag as KTag,
  Trash as KTrash,
  TriangleAlert as KTriangleAlert,
  Type as KType,
  Trophy as KTrophy,
  Underline as KUnderline,
  Undo as KUndo,
  Upload as KUpload,
  User as KUser,
  UserCheck as KUserCheck,
  UserMinus as KUserMinus,
  UserPlus as KUserPlus,
  Users as KUsers,
  WifiOff as KWifiOff,
  X as KX,
} from "kubai-icons-react/line";

export type AnimatedIconProps = KubaiIconProps;

function createLineIcon(
  Icon: ComponentType<KubaiIconProps & { ref?: React.Ref<SVGSVGElement> }>,
  displayName: string,
  defaults: {
    variant?: KubaiIconProps["variant"];
    strokeWidth?: number;
    trigger?: KubaiIconProps["trigger"];
  } = {}
) {
  const {
    variant: defaultVariant = "solid-tint",
    strokeWidth: defaultStrokeWidth = 1.85,
    trigger: defaultTrigger = "parent",
  } = defaults;

  const Wrapped = forwardRef<SVGSVGElement, KubaiIconProps>(function WrappedIcon(
    {
      variant = defaultVariant,
      strokeWidth = defaultStrokeWidth,
      trigger = defaultTrigger,
      ...props
    },
    ref
  ) {
    return (
      <Icon
        ref={ref}
        variant={variant}
        strokeWidth={strokeWidth}
        trigger={trigger}
        {...props}
      />
    );
  });
  Wrapped.displayName = displayName;
  return Wrapped;
}

const OUTLINE = { variant: "outline" as const, strokeWidth: 1.9 };
const SPINNER = {
  variant: "outline" as const,
  strokeWidth: 2,
  trigger: "none" as const,
};

// Semantic & object icons (solid-tint: subtle theme-tinted interior + rounded animated stroke)
export const Activity = createLineIcon(KActivity, "Activity");
export const AlertCircle = createLineIcon(KCircleAlert, "AlertCircle");
export const AlertTriangle = createLineIcon(KTriangleAlert, "AlertTriangle");
export const AtSign = createLineIcon(KAtSign, "AtSign");
export const Ban = createLineIcon(KBan, "Ban");
export const BarChart3 = createLineIcon(KChartBar, "BarChart3");
export const Bell = createLineIcon(KBell, "Bell");
export const BellOff = createLineIcon(KBellOff, "BellOff");
export const BellRing = createLineIcon(KBellRing, "BellRing");
export const Bookmark = createLineIcon(KBookmark, "Bookmark");
export const BookmarkCheck = createLineIcon(KBookmarkCheck, "BookmarkCheck");
export const Briefcase = createLineIcon(KBriefcase, "Briefcase");
export const Building2 = createLineIcon(KBuilding, "Building2");
export const Calendar = createLineIcon(KCalendar, "Calendar");
export const CalendarClock = createLineIcon(KCalendarClock, "CalendarClock");
export const CalendarDays = createLineIcon(KCalendarDays, "CalendarDays");
export const CheckCircle2 = createLineIcon(KCircleCheck, "CheckCircle2");
export const CheckSquare = createLineIcon(KCheckbox, "CheckSquare");
export const Clock = createLineIcon(KClock, "Clock");
export const Code2 = createLineIcon(KSquareCode, "Code2");
export const Columns3 = createLineIcon(KColumns, "Columns3");
export const Download = createLineIcon(KDownload, "Download");
export const ExternalLink = createLineIcon(KExternalLink, "ExternalLink");
export const Eye = createLineIcon(KEye, "Eye");
export const FileText = createLineIcon(KFileText, "FileText");
export const Flag = createLineIcon(KFlag, "Flag");
export const FolderKanban = createLineIcon(KFolderKanban, "FolderKanban");
export const GanttChartSquare = createLineIcon(KChartGantt, "GanttChartSquare");
export const GitBranch = createLineIcon(KGitBranch, "GitBranch");
export const Grid = createLineIcon(KGrid, "Grid");
export const Highlighter = createLineIcon(KHighlighter, "Highlighter");
export const Image = createLineIcon(KImage, "Image");
export const Inbox = createLineIcon(KInbox, "Inbox");
export const Kanban = createLineIcon(KKanban, "Kanban");
export const KeyRound = createLineIcon(KKeyRound, "KeyRound");
export const Layers = createLineIcon(KLayers, "Layers");
export const LayoutDashboard = createLineIcon(KLayoutDashboard, "LayoutDashboard");
export const LayoutGrid = createLineIcon(KLayoutGrid, "LayoutGrid");
export const Lightbulb = createLineIcon(KLightbulb, "Lightbulb");
export const Link = createLineIcon(KLink, "Link");
export const Link2 = createLineIcon(KLink2, "Link2");
export const ListChecks = createLineIcon(KListChecks, "ListChecks");
export const ListFilter = createLineIcon(KFilter, "ListFilter");
export const ListTodo = createLineIcon(KListTodo, "ListTodo");
export const Lock = createLineIcon(KLock, "Lock");
export const LogOut = createLineIcon(KLogOut, "LogOut");
export const Megaphone = createLineIcon(KMegaphone, "Megaphone");
export const MessageSquare = createLineIcon(KMessageSquare, "MessageSquare");
export const Monitor = createLineIcon(KMonitor, "Monitor");
export const Moon = createLineIcon(KMoon, "Moon");
export const NotebookPen = createLineIcon(KNotebookPen, "NotebookPen");
export const Paperclip = createLineIcon(KPaperclip, "Paperclip");
export const Pencil = createLineIcon(KPencil, "Pencil");
export const Pin = createLineIcon(KPin, "Pin");
export const Power = createLineIcon(KPower, "Power");
export const Quote = createLineIcon(KQuote, "Quote");
export const RefreshCw = createLineIcon(KRotateCw, "RefreshCw");
export const RotateCcw = createLineIcon(KRotateCcw, "RotateCcw");
export const Search = createLineIcon(KSearch, "Search");
export const Send = createLineIcon(KSend, "Send");
export const Settings = createLineIcon(KSettings, "Settings");
export const Share2 = createLineIcon(KShare2, "Share2");
export const ShieldAlert = createLineIcon(KShieldAlert, "ShieldAlert");
export const ShieldCheck = createLineIcon(KShieldCheck, "ShieldCheck");
export const SlidersHorizontal = createLineIcon(KSliders, "SlidersHorizontal");
export const StickyNote = createLineIcon(KStickyNote, "StickyNote");
export const Sun = createLineIcon(KSun, "Sun");
export const Table2 = createLineIcon(KTable, "Table2");
export const Tag = createLineIcon(KTag, "Tag");
export const Trash2 = createLineIcon(KTrash, "Trash2");
export const Trophy = createLineIcon(KTrophy, "Trophy");
export const ChartArea = createLineIcon(KChartArea, "ChartArea");
export const ChartColumn = createLineIcon(KChartColumnIncreasing, "ChartColumn");
export const Flame = createLineIcon(KFlame, "Flame");
export const Upload = createLineIcon(KUpload, "Upload");
export const User = createLineIcon(KUser, "User");
export const UserCheck = createLineIcon(KUserCheck, "UserCheck");
export const UserMinus = createLineIcon(KUserMinus, "UserMinus");
export const UserPlus = createLineIcon(KUserPlus, "UserPlus");
export const Users = createLineIcon(KUsers, "Users");
export const WifiOff = createLineIcon(KWifiOff, "WifiOff");

// Micro structural, directional, and formatting glyphs (crisp animated outline)
export const ArrowDown = createLineIcon(KArrowDown, "ArrowDown", OUTLINE);
export const ArrowLeft = createLineIcon(KArrowLeft, "ArrowLeft", OUTLINE);
export const ArrowRight = createLineIcon(KArrowRight, "ArrowRight", OUTLINE);
export const ArrowUp = createLineIcon(KArrowUp, "ArrowUp", OUTLINE);
export const Bold = createLineIcon(KBold, "Bold", OUTLINE);
export const Check = createLineIcon(KCheck, "Check", OUTLINE);
export const CheckCheck = createLineIcon(KCheckCheck, "CheckCheck", OUTLINE);
export const ChevronDown = createLineIcon(KChevronDown, "ChevronDown", OUTLINE);
export const ChevronLeft = createLineIcon(KChevronLeft, "ChevronLeft", OUTLINE);
export const ChevronRight = createLineIcon(KChevronRight, "ChevronRight", OUTLINE);
export const Circle = createLineIcon(KCircle, "Circle", OUTLINE);
export const Code = createLineIcon(KCode, "Code", OUTLINE);
export const CornerDownRight = createLineIcon(KCornerDownRight, "CornerDownRight", OUTLINE);
export const GripVertical = createLineIcon(KGripVertical, "GripVertical", OUTLINE);
export const Hash = createLineIcon(KHash, "Hash", OUTLINE);
export const Heading1 = createLineIcon(KHeading1, "Heading1", OUTLINE);
export const Heading2 = createLineIcon(KHeading2, "Heading2", OUTLINE);
export const Heading3 = createLineIcon(KHeading3, "Heading3", OUTLINE);
export const Italic = createLineIcon(KItalic, "Italic", OUTLINE);
export const List = createLineIcon(KList, "List", OUTLINE);
export const ListOrdered = createLineIcon(KListOrdered, "ListOrdered", OUTLINE);
export const Menu = createLineIcon(KMenu, "Menu", OUTLINE);
export const Minus = createLineIcon(KMinus, "Minus", OUTLINE);
export const MoreHorizontal = createLineIcon(KMoreHorizontal, "MoreHorizontal", OUTLINE);
export const Plus = createLineIcon(KPlus, "Plus", OUTLINE);
export const Redo = createLineIcon(KRedo, "Redo", OUTLINE);
export const Strikethrough = createLineIcon(KStrikethrough, "Strikethrough", OUTLINE);
export const Type = createLineIcon(KType, "Type", OUTLINE);
export const Underline = createLineIcon(KUnderline, "Underline", OUTLINE);
export const Undo = createLineIcon(KUndo, "Undo", OUTLINE);
export const X = createLineIcon(KX, "X", OUTLINE);

// Spinner
export const Loader2 = createLineIcon(KLoaderCircle, "Loader2", SPINNER);

export * from "./layered";
