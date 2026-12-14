"use client";

import { forwardRef } from "react";
import type { ComponentType } from "react";
import type { LucideProps } from "lucide-react";
import {
  Activity as LActivity,
  AlertCircle as LAlertCircle,
  AlertTriangle as LAlertTriangle,
  ArrowDown as LArrowDown,
  ArrowLeft as LArrowLeft,
  ArrowRight as LArrowRight,
  ArrowUp as LArrowUp,
  AtSign as LAtSign,
  Ban as LBan,
  BarChart3 as LBarChart3,
  Bell as LBell,
  BellOff as LBellOff,
  BellRing as LBellRing,
  Bold as LBold,
  Bookmark as LBookmark,
  BookmarkCheck as LBookmarkCheck,
  Briefcase as LBriefcase,
  Building2 as LBuilding2,
  Calendar as LCalendar,
  CalendarClock as LCalendarClock,
  CalendarDays as LCalendarDays,
  CalendarPlus as LCalendarPlus,
  ChartArea as LChartArea,
  ChartColumn as LChartColumn,
  Check as LCheck,
  CheckCheck as LCheckCheck,
  CheckCircle2 as LCheckCircle2,
  CheckSquare as LCheckSquare,
  ChevronDown as LChevronDown,
  ChevronLeft as LChevronLeft,
  ChevronRight as LChevronRight,
  Circle as LCircle,
  Clock as LClock,
  Code as LCode,
  Code2 as LCode2,
  Columns3 as LColumns3,
  Copy as LCopy,
  CornerDownRight as LCornerDownRight,
  CornerUpLeft as LCornerUpLeft,
  Crown as LCrown,
  Download as LDownload,
  ExternalLink as LExternalLink,
  Eye as LEye,
  File as LFile,
  FileArchive as LFileArchive,
  FileAudio as LFileAudio,
  FileCode as LFileCode,
  FileImage as LFileImage,
  FileSpreadsheet as LFileSpreadsheet,
  FileText as LFileText,
  FileVideo as LFileVideo,
  Film as LFilm,
  Flag as LFlag,
  Flame as LFlame,
  FolderKanban as LFolderKanban,
  GanttChartSquare as LGanttChartSquare,
  GitBranch as LGitBranch,
  Grid as LGrid,
  GripVertical as LGripVertical,
  Hand as LHand,
  Hash as LHash,
  Heading1 as LHeading1,
  Heading2 as LHeading2,
  Heading3 as LHeading3,
  HelpCircle as LHelpCircle,
  Highlighter as LHighlighter,
  Image as LImage,
  ImagePlus as LImagePlus,
  Inbox as LInbox,
  Info as LInfo,
  Italic as LItalic,
  Kanban as LKanban,
  KeyRound as LKeyRound,
  Layers as LLayers,
  LayoutDashboard as LLayoutDashboard,
  LayoutGrid as LLayoutGrid,
  Lightbulb as LLightbulb,
  Link as LLink,
  Link2 as LLink2,
  List as LList,
  ListChecks as LListChecks,
  ListFilter as LListFilter,
  ListOrdered as LListOrdered,
  ListTodo as LListTodo,
  Loader2 as LLoader2,
  Lock as LLock,
  LogOut as LLogOut,
  MailOpen as LMailOpen,
  Maximize2 as LMaximize2,
  Megaphone as LMegaphone,
  Menu as LMenu,
  MessageCircle as LMessageCircle,
  MessageSquare as LMessageSquare,
  MessageSquarePlus as LMessageSquarePlus,
  MessagesSquare as LMessagesSquare,
  Mic as LMic,
  MicOff as LMicOff,
  Minimize2 as LMinimize2,
  Minus as LMinus,
  Monitor as LMonitor,
  Moon as LMoon,
  MoreHorizontal as LMoreHorizontal,
  NotebookPen as LNotebookPen,
  PanelRight as LPanelRight,
  Paperclip as LPaperclip,
  Pencil as LPencil,
  Phone as LPhone,
  PhoneCall as LPhoneCall,
  PhoneOff as LPhoneOff,
  Pin as LPin,
  PinOff as LPinOff,
  Plus as LPlus,
  Power as LPower,
  Presentation as LPresentation,
  Quote as LQuote,
  Redo as LRedo,
  RefreshCw as LRefreshCw,
  RotateCcw as LRotateCcw,
  ScreenShare as LScreenShare,
  ScreenShareOff as LScreenShareOff,
  Search as LSearch,
  Send as LSend,
  SendHorizontal as LSendHorizontal,
  Settings as LSettings,
  Share2 as LShare2,
  ShieldAlert as LShieldAlert,
  ShieldCheck as LShieldCheck,
  SlidersHorizontal as LSlidersHorizontal,
  Smile as LSmile,
  SmilePlus as LSmilePlus,
  Sparkles as LSparkles,
  Sticker as LSticker,
  StickyNote as LStickyNote,
  Strikethrough as LStrikethrough,
  Sun as LSun,
  Table2 as LTable2,
  Tag as LTag,
  Trash2 as LTrash2,
  Trophy as LTrophy,
  Type as LType,
  Underline as LUnderline,
  Undo as LUndo,
  Upload as LUpload,
  User as LUser,
  UserCheck as LUserCheck,
  UserMinus as LUserMinus,
  UserPlus as LUserPlus,
  Users as LUsers,
  Video as LVideo,
  VideoOff as LVideoOff,
  WifiOff as LWifiOff,
  X as LX,
  Zap as LZap,
  ZoomIn as LZoomIn,
  ZoomOut as LZoomOut,
} from "lucide-react";

export type AnimatedIconProps = LucideProps & {
  variant?: string;
  trigger?: string;
  hover?: boolean;
};

function createIcon(
  Icon: ComponentType<LucideProps & { ref?: React.Ref<SVGSVGElement> }>,
  displayName: string,
  defaultStrokeWidth = 1.75
) {
  const Wrapped = forwardRef<SVGSVGElement, AnimatedIconProps>(
    function WrappedIcon(
      {
        strokeWidth = defaultStrokeWidth,
        // Strip legacy Kubai props if passed anywhere
        variant: _variant,
        trigger: _trigger,
        hover: _hover,
        ...props
      },
      ref
    ) {
      void _variant;
      void _trigger;
      void _hover;
      return <Icon ref={ref} strokeWidth={strokeWidth} {...props} />;
    }
  );
  Wrapped.displayName = displayName;
  return Wrapped;
}

// Semantic & UI icons (crisp Lucide stroke icons)
export const Activity = createIcon(LActivity, "Activity");
export const AlertCircle = createIcon(LAlertCircle, "AlertCircle");
export const AlertTriangle = createIcon(LAlertTriangle, "AlertTriangle");
export const AtSign = createIcon(LAtSign, "AtSign");
export const Ban = createIcon(LBan, "Ban");
export const BarChart3 = createIcon(LBarChart3, "BarChart3");
export const Bell = createIcon(LBell, "Bell");
export const BellOff = createIcon(LBellOff, "BellOff");
export const BellRing = createIcon(LBellRing, "BellRing");
export const Bookmark = createIcon(LBookmark, "Bookmark");
export const BookmarkCheck = createIcon(LBookmarkCheck, "BookmarkCheck");
export const Briefcase = createIcon(LBriefcase, "Briefcase");
export const Building2 = createIcon(LBuilding2, "Building2");
export const Calendar = createIcon(LCalendar, "Calendar");
export const CalendarClock = createIcon(LCalendarClock, "CalendarClock");
export const CalendarDays = createIcon(LCalendarDays, "CalendarDays");
export const CheckCircle2 = createIcon(LCheckCircle2, "CheckCircle2");
export const CheckSquare = createIcon(LCheckSquare, "CheckSquare");
export const Clock = createIcon(LClock, "Clock");
export const Code2 = createIcon(LCode2, "Code2");
export const Columns3 = createIcon(LColumns3, "Columns3");
export const Download = createIcon(LDownload, "Download");
export const ExternalLink = createIcon(LExternalLink, "ExternalLink");
export const Eye = createIcon(LEye, "Eye");
export const FileText = createIcon(LFileText, "FileText");
export const Flag = createIcon(LFlag, "Flag");
export const FolderKanban = createIcon(LFolderKanban, "FolderKanban");
export const GanttChartSquare = createIcon(LGanttChartSquare, "GanttChartSquare");
export const GitBranch = createIcon(LGitBranch, "GitBranch");
export const Grid = createIcon(LGrid, "Grid");
export const Highlighter = createIcon(LHighlighter, "Highlighter");
export const Image = createIcon(LImage, "Image");
export const Inbox = createIcon(LInbox, "Inbox");
export const Kanban = createIcon(LKanban, "Kanban");
export const KeyRound = createIcon(LKeyRound, "KeyRound");
export const Layers = createIcon(LLayers, "Layers");
export const LayoutDashboard = createIcon(LLayoutDashboard, "LayoutDashboard");
export const LayoutGrid = createIcon(LLayoutGrid, "LayoutGrid");
export const Lightbulb = createIcon(LLightbulb, "Lightbulb");
export const Link = createIcon(LLink, "Link");
export const Link2 = createIcon(LLink2, "Link2");
export const ListChecks = createIcon(LListChecks, "ListChecks");
export const ListFilter = createIcon(LListFilter, "ListFilter");
export const ListTodo = createIcon(LListTodo, "ListTodo");
export const Lock = createIcon(LLock, "Lock");
export const LogOut = createIcon(LLogOut, "LogOut");
export const Megaphone = createIcon(LMegaphone, "Megaphone");
export const MessageSquare = createIcon(LMessageSquare, "MessageSquare");
export const Mic = createIcon(LMic, "Mic");
export const MicOff = createIcon(LMicOff, "MicOff");
export const Minimize2 = createIcon(LMinimize2, "Minimize2");
export const Monitor = createIcon(LMonitor, "Monitor");
export const Moon = createIcon(LMoon, "Moon");
export const NotebookPen = createIcon(LNotebookPen, "NotebookPen");
export const Paperclip = createIcon(LPaperclip, "Paperclip");
export const Pencil = createIcon(LPencil, "Pencil");
export const Phone = createIcon(LPhone, "Phone");
export const PhoneCall = createIcon(LPhoneCall, "PhoneCall");
export const PhoneOff = createIcon(LPhoneOff, "PhoneOff");

export const PhoneHangUp = forwardRef<SVGSVGElement, AnimatedIconProps>(
  function PhoneHangUp(
    {
      strokeWidth = 1.85,
      className,
      variant: _variant,
      trigger: _trigger,
      hover: _hover,
      ...props
    },
    ref
  ) {
    void _variant;
    void _trigger;
    void _hover;
    return (
      <LPhone
        ref={ref}
        strokeWidth={strokeWidth}
        className={className ? `rotate-[135deg] ${className}` : "rotate-[135deg]"}
        {...props}
      />
    );
  }
);
PhoneHangUp.displayName = "PhoneHangUp";

export const Pin = createIcon(LPin, "Pin");
export const ScreenShare = createIcon(LScreenShare, "ScreenShare");
export const ScreenShareOff = createIcon(LScreenShareOff, "ScreenShareOff");
export const VideoOff = createIcon(LVideoOff, "VideoOff");
export const Power = createIcon(LPower, "Power");
export const Quote = createIcon(LQuote, "Quote");
export const RefreshCw = createIcon(LRefreshCw, "RefreshCw");
export const RotateCcw = createIcon(LRotateCcw, "RotateCcw");
export const Search = createIcon(LSearch, "Search");
export const Send = createIcon(LSend, "Send");
export const Settings = createIcon(LSettings, "Settings");
export const Share2 = createIcon(LShare2, "Share2");
export const ShieldAlert = createIcon(LShieldAlert, "ShieldAlert");
export const ShieldCheck = createIcon(LShieldCheck, "ShieldCheck");
export const SlidersHorizontal = createIcon(LSlidersHorizontal, "SlidersHorizontal");
export const StickyNote = createIcon(LStickyNote, "StickyNote");
export const Sun = createIcon(LSun, "Sun");
export const Table2 = createIcon(LTable2, "Table2");
export const Tag = createIcon(LTag, "Tag");
export const Trash2 = createIcon(LTrash2, "Trash2");
export const Trophy = createIcon(LTrophy, "Trophy");
export const ChartArea = createIcon(LChartArea, "ChartArea");
export const ChartColumn = createIcon(LChartColumn, "ChartColumn");
export const Flame = createIcon(LFlame, "Flame");
export const Upload = createIcon(LUpload, "Upload");
export const User = createIcon(LUser, "User");
export const UserCheck = createIcon(LUserCheck, "UserCheck");
export const UserMinus = createIcon(LUserMinus, "UserMinus");
export const UserPlus = createIcon(LUserPlus, "UserPlus");
export const Users = createIcon(LUsers, "Users");
export const WifiOff = createIcon(LWifiOff, "WifiOff");

// Micro structural, directional, and formatting glyphs
export const ArrowDown = createIcon(LArrowDown, "ArrowDown", 1.85);
export const ArrowLeft = createIcon(LArrowLeft, "ArrowLeft", 1.85);
export const ArrowRight = createIcon(LArrowRight, "ArrowRight", 1.85);
export const ArrowUp = createIcon(LArrowUp, "ArrowUp", 1.85);
export const Bold = createIcon(LBold, "Bold", 1.85);
export const Check = createIcon(LCheck, "Check", 2);
export const CheckCheck = createIcon(LCheckCheck, "CheckCheck", 1.85);
export const ChevronDown = createIcon(LChevronDown, "ChevronDown", 1.85);
export const ChevronLeft = createIcon(LChevronLeft, "ChevronLeft", 1.85);
export const ChevronRight = createIcon(LChevronRight, "ChevronRight", 1.85);
export const Circle = createIcon(LCircle, "Circle", 1.85);
export const Code = createIcon(LCode, "Code", 1.85);
export const CornerDownRight = createIcon(LCornerDownRight, "CornerDownRight", 1.85);
export const GripVertical = createIcon(LGripVertical, "GripVertical", 1.85);
export const Hash = createIcon(LHash, "Hash", 1.85);
export const Heading1 = createIcon(LHeading1, "Heading1", 1.85);
export const Heading2 = createIcon(LHeading2, "Heading2", 1.85);
export const Heading3 = createIcon(LHeading3, "Heading3", 1.85);
export const Italic = createIcon(LItalic, "Italic", 1.85);
export const List = createIcon(LList, "List", 1.85);
export const ListOrdered = createIcon(LListOrdered, "ListOrdered", 1.85);
export const Menu = createIcon(LMenu, "Menu", 1.85);
export const Minus = createIcon(LMinus, "Minus", 1.85);
export const MoreHorizontal = createIcon(LMoreHorizontal, "MoreHorizontal", 1.85);
export const Plus = createIcon(LPlus, "Plus", 1.85);
export const Redo = createIcon(LRedo, "Redo", 1.85);
export const Strikethrough = createIcon(LStrikethrough, "Strikethrough", 1.85);
export const Type = createIcon(LType, "Type", 1.85);
export const Underline = createIcon(LUnderline, "Underline", 1.85);
export const Undo = createIcon(LUndo, "Undo", 1.85);
export const X = createIcon(LX, "X", 1.85);

// Spinner
export const Loader2 = createIcon(LLoader2, "Loader2", 2);

// Chat + file-type icons
export const Info = createIcon(LInfo, "Info");
export const Maximize2 = createIcon(LMaximize2, "Maximize2");
export const MessageCircle = createIcon(LMessageCircle, "MessageCircle");
export const MessagesSquare = createIcon(LMessagesSquare, "MessagesSquare");
export const PanelRight = createIcon(LPanelRight, "PanelRight");
export const Crown = createIcon(LCrown, "Crown");
export const Hand = createIcon(LHand, "Hand");
export const PinOff = createIcon(LPinOff, "PinOff");
export const Video = createIcon(LVideo, "Video");
export const MailOpen = createIcon(LMailOpen, "MailOpen");
export const MessageSquarePlus = createIcon(LMessageSquarePlus, "MessageSquarePlus");
export const CalendarPlus = createIcon(LCalendarPlus, "CalendarPlus");
export const HelpCircle = createIcon(LHelpCircle, "HelpCircle");
export const Copy = createIcon(LCopy, "Copy");
export const Smile = createIcon(LSmile, "Smile");
export const SmilePlus = createIcon(LSmilePlus, "SmilePlus");
export const ImagePlus = createIcon(LImagePlus, "ImagePlus");
export const SendHorizontal = createIcon(LSendHorizontal, "SendHorizontal");
export const CornerUpLeft = createIcon(LCornerUpLeft, "CornerUpLeft");
export const Zap = createIcon(LZap, "Zap");
export const File = createIcon(LFile, "File");
export const FileSpreadsheet = createIcon(LFileSpreadsheet, "FileSpreadsheet");
export const FileImage = createIcon(LFileImage, "FileImage");
export const FileVideo = createIcon(LFileVideo, "FileVideo");
export const FileAudio = createIcon(LFileAudio, "FileAudio");
export const FileArchive = createIcon(LFileArchive, "FileArchive");
export const FileCode = createIcon(LFileCode, "FileCode");
export const Presentation = createIcon(LPresentation, "Presentation");
export const ZoomIn = createIcon(LZoomIn, "ZoomIn");
export const ZoomOut = createIcon(LZoomOut, "ZoomOut");
export const Sparkles = createIcon(LSparkles, "Sparkles");
export const Sticker = createIcon(LSticker, "Sticker");
export const Film = createIcon(LFilm, "Film");

export * from "./layered";
