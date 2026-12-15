"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Bell,
  BellOff,
  BellRing,
  Building2,
  Calendar,
  Check,
  KeyRound,
  LayeredShieldCheck,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Tag,
  Trash2,
  User,
  X,
} from "@/components/icons";
import {
  DEFAULT_DICEBEAR_STYLE,
  DICEBEAR_STYLES,
  type DiceBearStyle,
  getDiceBearAvatarUrl,
} from "@/lib/avatar";
import {
  Clock,
  Database,
  Download,
  HardDrive,
  Monitor,
  Moon,
  Palette,
  Sun,
  Volume2,
} from "lucide-react";
import { toast } from "sonner";
import { formatFileSize, getServerTodayStr } from "@/lib/utils";
import { useTheme, type ThemeMode, type UiTheme } from "@/components/shared/theme-provider";
import type { SessionUser } from "@/lib/permissions";
import {
  type DesktopPermissionState,
  getDesktopNotificationPermission,
  isDesktopNotifyEnabled,
  registerWebPushSubscription,
  requestDesktopNotificationPermission,
  setDesktopNotifyEnabled,
  unlockBrowserSound,
} from "@/lib/notifications/desktop-notify";
import {
  createOfficeHolidayAction,
  deleteOfficeHolidayAction,
} from "@/actions/holidays";
import { DatePicker } from "@/components/ui/date-picker";
import {
  changePasswordAction,
  createDepartmentAction,
  createTagAction,
  deleteDepartmentAction,
  deleteTagAction,
  updateDepartmentAction,
  updateProfileAction,
} from "@/actions/employees";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RoleBadge } from "@/components/shared/badges";
import { UserAvatar } from "@/components/ui/avatar";

export function SettingsClient({
  user,
  departments,
  tags,
  holidays = [],
}: {
  user: SessionUser;
  departments: { id: string; name: string; description: string | null; _count: { users: number } }[];
  tags: { id: string; name: string; color: string; _count: { tasks: number } }[];
  holidays?: { id: string; date: string; name: string }[];
}) {
  const router = useRouter();
  const { theme, setTheme, uiTheme, setUiTheme } = useTheme();

  // Profile form
  const [name, setName] = useState(user.name);
  const [designation, setDesignation] = useState(user.designation || "");
  const [avatarUrl, setAvatarUrl] = useState(user.avatarUrl || "");
  const googlePhotoUrl =
    user.googleAvatarUrl ||
    (user.avatarUrl && !user.avatarUrl.startsWith("https://api.dicebear.com/")
      ? user.avatarUrl
      : null);
  const [diceBearStyle, setDiceBearStyle] = useState<DiceBearStyle>(
    DEFAULT_DICEBEAR_STYLE
  );
  const [avatarVariant, setAvatarVariant] = useState(0);
  const [savingProfile, setSavingProfile] = useState(false);

  const selectDiceBearStyle = (style: DiceBearStyle, variant = avatarVariant) => {
    setDiceBearStyle(style);
    const seed =
      variant === 0
        ? name || user.name || user.email
        : `${name || user.name || user.email}-${variant}`;
    setAvatarUrl(getDiceBearAvatarUrl(seed, style));
  };

  const shuffleDiceBearAvatar = () => {
    const nextVariant = avatarVariant + 1;
    setAvatarVariant(nextVariant);
    selectDiceBearStyle(diceBearStyle, nextVariant);
  };

  // Password form
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  // Department form
  const [deptName, setDeptName] = useState("");
  const [deptDesc, setDeptDesc] = useState("");
  const [savingDept, setSavingDept] = useState(false);
  const [editingDeptId, setEditingDeptId] = useState<string | null>(null);
  const [editDeptName, setEditDeptName] = useState("");
  const [editDeptDesc, setEditDeptDesc] = useState("");

  // Tag form
  const [tagName, setTagName] = useState("");
  const [tagColor, setTagColor] = useState("#B55E27");
  const [savingTag, setSavingTag] = useState(false);

  // Office Holidays state
  const [holidayList, setHolidayList] = useState(holidays);
  const [holidayDate, setHolidayDate] = useState("");
  const [holidayName, setHolidayName] = useState("");
  const [savingHoliday, setSavingHoliday] = useState(false);
  const [deletingHolidayId, setDeletingHolidayId] = useState<string | null>(
    null
  );

  // Notification preferences
  const [desktopPerm, setDesktopPerm] =
    useState<DesktopPermissionState>("default");
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);

  // Admin Database Backups state
  const [backups, setBackups] = useState<
    {
      fileName: string;
      type: "auto" | "manual";
      sizeBytes: number;
      createdAt: string;
    }[]
  >([]);
  const [backupsLoaded, setBackupsLoaded] = useState(false);
  const [loadingBackups, setLoadingBackups] = useState(false);
  const [creatingBackup, setCreatingBackup] = useState(false);
  const [deletingBackupName, setDeletingBackupName] = useState<string | null>(
    null
  );

  const loadBackups = async () => {
    setLoadingBackups(true);
    try {
      const res = await fetch("/api/admin/backups", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Could not load backups");
        return;
      }
      setBackups(Array.isArray(json.backups) ? json.backups : []);
      setBackupsLoaded(true);
    } catch {
      toast.error("Failed to fetch database backups");
    } finally {
      setLoadingBackups(false);
    }
  };

  const handleManualBackup = async () => {
    setCreatingBackup(true);
    try {
      const res = await fetch("/api/admin/backups", { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Backup failed");
        return;
      }
      if (Array.isArray(json.backups)) {
        setBackups(json.backups);
      } else if (json.backup) {
        setBackups((prev) => [json.backup, ...prev]);
      }
      setBackupsLoaded(true);
      toast.success(
        `Database backup created (${formatFileSize(json.backup?.sizeBytes ?? 0)})`
      );
    } catch {
      toast.error("Failed to create database backup");
    } finally {
      setCreatingBackup(false);
    }
  };

  const handleDeleteBackup = async (fileName: string) => {
    setDeletingBackupName(fileName);
    try {
      const res = await fetch(
        `/api/admin/backups/${encodeURIComponent(fileName)}`,
        { method: "DELETE" }
      );
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Could not delete backup");
        return;
      }
      setBackups((prev) => prev.filter((b) => b.fileName !== fileName));
      toast.success("Backup deleted");
    } catch {
      toast.error("Failed to delete backup");
    } finally {
      setDeletingBackupName(null);
    }
  };

  useEffect(() => {
    const syncNotif = () => {
      setDesktopPerm(getDesktopNotificationPermission());
      setNotificationsEnabled(isDesktopNotifyEnabled());
    };
    syncNotif();
    window.addEventListener("meridian:notifications-pref-changed", syncNotif);
    return () =>
      window.removeEventListener(
        "meridian:notifications-pref-changed",
        syncNotif
      );
  }, []);

  const handleToggleNotifications = async (checked: boolean) => {
    if (!checked) {
      setNotificationsEnabled(true);
      setDesktopNotifyEnabled(true);
      toast.info(
        "Popup notifications and browser sound are required and cannot be turned off."
      );
      return;
    }

    if (desktopPerm === "default") {
      const perm = await requestDesktopNotificationPermission();
      setDesktopPerm(perm);
      if (perm === "denied") {
        toast.error(
          "Browser blocked notifications. Enable them in your browser site settings."
        );
        return;
      }
    }

    setNotificationsEnabled(true);
    setDesktopNotifyEnabled(true);
    await unlockBrowserSound(true);
    window.dispatchEvent(new CustomEvent("meridian:notifications-pref-changed"));
    await registerWebPushSubscription();
    toast.success("Popup notifications & browser sound active");
  };

  const [savedProfile, setSavedProfile] = useState({
    name: user.name || "",
    designation: user.designation || "",
    avatarUrl: user.avatarUrl || "",
  });

  const hasProfileChanges =
    name.trim() !== savedProfile.name.trim() ||
    designation.trim() !== savedProfile.designation.trim() ||
    avatarUrl.trim() !== savedProfile.avatarUrl.trim();

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasProfileChanges || savingProfile) return;
    setSavingProfile(true);
    const res = await updateProfileAction({ name, designation, avatarUrl });
    setSavingProfile(false);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    setSavedProfile({
      name: name.trim(),
      designation: designation.trim(),
      avatarUrl: avatarUrl.trim(),
    });
    toast.success("Profile updated");
    router.refresh();
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPassword(true);
    const res = await changePasswordAction({ currentPassword, newPassword });
    setSavingPassword(false);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    toast.success("Password updated successfully");
    setCurrentPassword("");
    setNewPassword("");
  };

  const handleAddDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deptName.trim()) return;
    setSavingDept(true);
    const res = await createDepartmentAction({
      name: deptName.trim(),
      description: deptDesc.trim() || null,
    });
    setSavingDept(false);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    toast.success("Department created");
    setDeptName("");
    setDeptDesc("");
    router.refresh();
  };

  const handleDeleteDept = async (id: string) => {
    const res = await deleteDepartmentAction(id);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    toast.success("Department removed");
    router.refresh();
  };

  const handleUpdateDept = async (id: string) => {
    const nextName = editDeptName.trim();
    const nextDesc = editDeptDesc.trim() || null;
    if (!nextName) return;

    const existing = departments.find((dept) => dept.id === id);
    if (
      existing &&
      existing.name.trim() === nextName &&
      (existing.description?.trim() || null) === nextDesc
    ) {
      toast.info("No changes to save");
      setEditingDeptId(null);
      return;
    }

    setSavingDept(true);
    const res = await updateDepartmentAction({
      id,
      name: nextName,
      description: nextDesc,
    });
    setSavingDept(false);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    toast.success("Department updated");
    setEditingDeptId(null);
    router.refresh();
  };

  const handleAddTag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tagName.trim()) return;
    setSavingTag(true);
    const res = await createTagAction({
      name: tagName.trim(),
      color: tagColor,
    });
    setSavingTag(false);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    toast.success("Tag created");
    setTagName("");
    router.refresh();
  };

  const handleDeleteTag = async (id: string) => {
    const res = await deleteTagAction(id);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    toast.success("Tag deleted");
    router.refresh();
  };

  const handleAddHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!holidayDate || !holidayName.trim() || savingHoliday) return;
    setSavingHoliday(true);
    const res = await createOfficeHolidayAction({
      date: holidayDate,
      name: holidayName.trim(),
    });
    setSavingHoliday(false);
    if (res.error || !res.holiday) {
      toast.error(res.error || "Could not add holiday");
      return;
    }
    const created = res.holiday;
    setHolidayList((prev) =>
      [...prev, created].sort((a, b) => b.date.localeCompare(a.date))
    );
    setHolidayDate("");
    setHolidayName("");
    toast.success(`Added holiday: ${created.name}`);
    router.refresh();
  };

  const handleDeleteHoliday = async (id: string) => {
    if (deletingHolidayId) return;
    setDeletingHolidayId(id);
    const res = await deleteOfficeHolidayAction(id);
    setDeletingHolidayId(null);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    setHolidayList((prev) => prev.filter((h) => h.id !== id));
    toast.success("Holiday removed");
    router.refresh();
  };

  const isAdmin = user.role === "ADMIN";
  const canManageTags = user.role === "ADMIN" || user.role === "MANAGER";

  return (
    <div className="space-y-5 w-full">
      <div>
        <h1 className="text-[24px] font-semibold tracking-tight text-[#20232B]">
          Settings
        </h1>
        <p className="text-[13px] text-[#737987] mt-0.5">
          Manage your profile, account security, company departments, and workspace labels.
        </p>
      </div>

      <Tabs
        defaultValue="profile"
        className="min-w-0 w-full"
        onValueChange={(val) => {
          if (val === "backups" && isAdmin && !backupsLoaded && !loadingBackups) {
            void loadBackups();
          }
        }}
      >
        <div className="max-w-full overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <TabsList className="inline-flex w-max max-w-none">
          <TabsTrigger value="profile" className="gap-1.5">
            <User className="h-3.5 w-3.5" />
            Profile
          </TabsTrigger>
          <TabsTrigger value="appearance" className="gap-1.5">
            <Palette className="h-3.5 w-3.5" />
            Appearance
          </TabsTrigger>
          <TabsTrigger value="notifications" className="gap-1.5">
            <Bell className="h-3.5 w-3.5" />
            Notifications
          </TabsTrigger>
          <TabsTrigger value="security" className="gap-1.5">
            <KeyRound className="h-3.5 w-3.5" />
            Security
          </TabsTrigger>
          {isAdmin && (
            <TabsTrigger value="departments" className="gap-1.5">
              <Building2 className="h-3.5 w-3.5" />
              Departments
            </TabsTrigger>
          )}
          {canManageTags && (
            <TabsTrigger value="tags" className="gap-1.5">
              <Tag className="h-3.5 w-3.5" />
              Task Tags
            </TabsTrigger>
          )}
          {isAdmin && (
            <TabsTrigger value="holidays" className="gap-1.5">
              <Calendar className="h-3.5 w-3.5" />
              Holidays
            </TabsTrigger>
          )}
          {isAdmin && (
            <TabsTrigger value="backups" className="gap-1.5">
              <Database className="h-3.5 w-3.5" />
              Backups
            </TabsTrigger>
          )}
        </TabsList>
        </div>

        {isAdmin && (
          <TabsContent value="backups">
            <Card>
              <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <Database className="h-4 w-4 text-[#B55E27] dark:text-[#E29763]" />
                    Database Backups
                  </CardTitle>
                  <CardDescription>
                    Automatic daily MySQL snapshots (1× per day, 14-day
                    retention) and on-demand manual backups.
                  </CardDescription>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={loadingBackups}
                    onClick={loadBackups}
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${
                        loadingBackups ? "animate-spin" : ""
                      }`}
                    />
                    Refresh
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={creatingBackup}
                    onClick={handleManualBackup}
                  >
                    {creatingBackup ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <HardDrive className="h-3.5 w-3.5" />
                    )}
                    {creatingBackup ? "Backing up..." : "Backup Database Now"}
                  </Button>
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                {/* Auto Daily Backup Status Banner */}
                <div className="dm-well flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[#EAECF0] bg-[#F7F8FA] dark:border-white/[0.08] dark:bg-[#111318] px-4 py-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Clock className="h-4 w-4 mt-0.5 shrink-0 text-[#B55E27] dark:text-[#E29763]" />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-[#20232B] dark:text-[#F4F6FA]">
                          Automatic Daily Backup
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200/80 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-950/50 dark:text-emerald-300">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                          Active · 1× / day
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11.5px] text-[#737987] dark:text-[#9CA3AF]">
                        Complete database{" "}
                        <code className="font-mono">.sql.gz</code> snapshots
                        stored securely on the server (all daily auto-backups
                        are retained until manually deleted).
                      </p>
                    </div>
                  </div>
                  <div className="text-[11px] text-[#737987] dark:text-[#9CA3AF] shrink-0">
                    {(() => {
                      const lastAuto = backups.find((b) => b.type === "auto");
                      return lastAuto
                        ? `Last auto: ${new Date(
                            lastAuto.createdAt
                          ).toLocaleString()}`
                        : "Runs automatically once daily";
                    })()}
                  </div>
                </div>

                {/* Backups List */}
                {loadingBackups && !backupsLoaded ? (
                  <div className="flex items-center justify-center py-10 text-xs text-[#737987] gap-2">
                    <Loader2 className="h-4 w-4 animate-spin text-[#B55E27] dark:text-[#E29763]" />
                    Checking &amp; loading backups...
                  </div>
                ) : backups.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#D5D9E2] dark:border-white/[0.1] py-10 text-center text-xs text-[#737987]">
                    No backups saved yet. Click{" "}
                    <strong>Backup Database Now</strong> to create your first
                    snapshot.
                  </div>
                ) : (
                  <div className="divide-y divide-[#EAECF0] dark:divide-white/[0.08] rounded-xl border border-[#EAECF0] dark:border-white/[0.08] overflow-hidden">
                    {backups.map((b) => (
                      <div
                        key={b.fileName}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-white dark:bg-[#13151A] px-4 py-3 hover:bg-[#F7F8FA]/80 dark:hover:bg-white/[0.03] transition-colors"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-medium text-[#20232B] dark:text-[#F4F6FA] truncate">
                              {b.fileName}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                                b.type === "auto"
                                  ? "bg-[#FBF2EC] text-[#9E4F1E] dark:bg-[#2A1E17] dark:text-[#E29763]"
                                  : "bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300"
                              }`}
                            >
                              {b.type}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-[#737987] dark:text-[#9CA3AF]">
                            {formatFileSize(b.sizeBytes)} ·{" "}
                            {new Date(b.createdAt).toLocaleString()}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-8 gap-1.5 text-xs"
                            asChild
                          >
                            <a
                              href={`/api/admin/backups/${encodeURIComponent(
                                b.fileName
                              )}`}
                              download={b.fileName}
                            >
                              <Download className="h-3.5 w-3.5" />
                              Download
                            </a>
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            disabled={deletingBackupName === b.fileName}
                            onClick={() => handleDeleteBackup(b.fileName)}
                            title="Delete backup"
                            className="h-8 w-8 text-[#737987] hover:bg-red-50 hover:text-red-600"
                          >
                            {deletingBackupName === b.fileName ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="h-3.5 w-3.5" />
                            )}
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        )}

        <TabsContent value="appearance">
          <Card>
            <CardHeader>
              <CardTitle>Workspace Theme</CardTitle>
              <CardDescription>
                Choose between the default Copper Obsidian interface or the
                Classic Indigo workspace theme.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* UI Theme Preset Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {(
                  [
                    {
                      id: "copper" as UiTheme,
                      name: "Copper Obsidian",
                      badge: "Default",
                      description:
                        "Burnished copper accents, generous pill controls, and obsidian dark morphism surfaces.",
                      swatchBg: "bg-[#13151A]",
                      swatchSidebar: "bg-[#0D0E11]",
                      swatchAccent: "bg-[#E29763]",
                      swatchSoft: "bg-[#2A1E17]",
                      swatchCard: "rounded-xl bg-[#1A1D24]",
                    },
                    {
                      id: "classic" as UiTheme,
                      name: "Classic Indigo",
                      badge: "Previous UI",
                      description:
                        "Clean Linear-inspired indigo palette (#635BDB) with crisp, compact corners and flat borders.",
                      swatchBg: "bg-[#F7F8FA]",
                      swatchSidebar: "bg-white",
                      swatchAccent: "bg-[#635BDB]",
                      swatchSoft: "bg-[#F0EFFF]",
                      swatchCard: "rounded-md bg-white border border-[#EAECF0]",
                    },
                  ] as const
                ).map((preset) => {
                  const active = uiTheme === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        setUiTheme(preset.id);
                        toast.success(`Switched to ${preset.name} theme`);
                      }}
                      className={`group text-left rounded-2xl border p-4 transition-all ${
                        active
                          ? "border-[#B55E27] bg-[#FBF2EC]/40 ring-2 ring-[#B55E27]/20 dark:border-[#E29763] dark:bg-[#2A1E17]/40 dark:ring-[#E29763]/20"
                          : "border-[#EAECF0] bg-white hover:border-[#D5D9E2] dark:border-white/[0.08] dark:bg-[#13151A] dark:hover:border-white/[0.16]"
                      }`}
                    >
                      {/* Mini UI Preview Wireframe */}
                      <div
                        className={`mb-3.5 flex h-24 overflow-hidden rounded-xl border border-black/10 dark:border-white/[0.08] p-2 gap-2 ${preset.swatchBg}`}
                      >
                        <div
                          className={`w-12 shrink-0 rounded-lg p-1.5 space-y-1.5 ${preset.swatchSidebar}`}
                        >
                          <div className={`h-2 w-6 rounded-full ${preset.swatchAccent}`} />
                          <div className={`h-1.5 w-full rounded ${preset.swatchSoft}`} />
                          <div className="h-1.5 w-3/4 rounded bg-black/10 dark:bg-white/10" />
                          <div className="h-1.5 w-4/5 rounded bg-black/10 dark:bg-white/10" />
                        </div>
                        <div className="flex-1 flex flex-col gap-1.5">
                          <div className="flex items-center justify-between">
                            <div className="h-2 w-16 rounded bg-black/15 dark:bg-white/20" />
                            <div className={`h-3 w-10 rounded-full ${preset.swatchAccent}`} />
                          </div>
                          <div className="grid grid-cols-2 gap-1.5 flex-1">
                            <div className={`p-1.5 ${preset.swatchCard}`}>
                              <div className={`h-1.5 w-8 rounded ${preset.swatchAccent}`} />
                              <div className="mt-1.5 h-1.5 w-12 rounded bg-black/10 dark:bg-white/15" />
                            </div>
                            <div className={`p-1.5 ${preset.swatchCard}`}>
                              <div className={`h-1.5 w-10 rounded ${preset.swatchSoft}`} />
                              <div className="mt-1.5 h-1.5 w-10 rounded bg-black/10 dark:bg-white/15" />
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-[#20232B] dark:text-[#F4F6FA]">
                            {preset.name}
                          </span>
                          <span className="rounded-full border border-[#EAECF0] bg-[#F7F8FA] px-2 py-0.5 text-[10px] font-semibold text-[#737987] dark:border-white/[0.08] dark:bg-[#191C23] dark:text-[#9CA3AF]">
                            {preset.badge}
                          </span>
                        </div>
                        {active && (
                          <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#B55E27] text-white dark:bg-[#E29763] dark:text-[#14100D]">
                            <Check className="h-3 w-3 stroke-[3]" />
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-[#737987] dark:text-[#9CA3AF]">
                        {preset.description}
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Color Mode Selector */}
              <div className="border-t border-[#EAECF0] dark:border-white/[0.08] pt-5 space-y-2.5">
                <div>
                  <p className="text-sm font-medium text-[#20232B] dark:text-[#F4F6FA]">
                    Color Mode
                  </p>
                  <p className="text-xs text-[#737987]">
                    Choose light, dark, or match your operating system automatically.
                  </p>
                </div>
                <div className="inline-flex items-center gap-1 rounded-full border border-[#EAECF0] bg-[#F7F8FA] p-1 dark:border-white/[0.08] dark:bg-[#111318]">
                  {(
                    [
                      { id: "light" as ThemeMode, label: "Light", icon: Sun },
                      { id: "dark" as ThemeMode, label: "Dark", icon: Moon },
                      { id: "system" as ThemeMode, label: "System", icon: Monitor },
                    ] as const
                  ).map((mode) => {
                    const ModeIcon = mode.icon;
                    const active = theme === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => setTheme(mode.id)}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                          active
                            ? "bg-white text-[#9E4F1E] shadow-xs dark:bg-[#2A1E17] dark:text-[#E29763]"
                            : "text-[#737987] hover:text-[#20232B] dark:text-[#9CA3AF] dark:hover:text-[#F4F6FA]"
                        }`}
                      >
                        <ModeIcon className="h-3.5 w-3.5" />
                        {mode.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="notifications">
          <Card>
            <CardHeader>
              <CardTitle>Notification Preferences</CardTitle>
              <CardDescription>
                Desktop popout alerts and browser notification sounds are
                always active on Taskquay so urgent tasks and Buzzes are never
                missed.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {desktopPerm === "unsupported" ? (
                <div className="dm-well rounded-[20px] border border-[#EAECF0] bg-[#F7F8FA] p-4 text-xs text-[#737987]">
                  Your browser does not support desktop push notifications.
                  In-app notifications and sounds will still work normally.
                </div>
              ) : (
                <div className="dm-well flex flex-wrap items-center justify-between gap-4 rounded-[20px] border border-[#EAECF0] bg-[#FAFBFC] p-4">
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <span
                      className={
                        notificationsEnabled && desktopPerm !== "denied"
                          ? "flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FBF2EC] text-[#B55E27] dark:bg-[#E29763]/15 dark:text-[#F0B489]"
                          : "flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F3F4F6] text-[#9CA3AF] dark:bg-white/[0.06]"
                      }
                    >
                      {notificationsEnabled && desktopPerm !== "denied" ? (
                        <BellRing className="h-4 w-4" />
                      ) : (
                        <BellOff className="h-4 w-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-semibold text-[#20232B]">
                          Desktop Popouts &amp; Browser Sound
                        </p>
                        <span className="rounded-full bg-[#FBF2EC] px-2 py-0.5 text-[10px] font-semibold text-[#B55E27] dark:bg-[#E29763]/15 dark:text-[#F0B489]">
                          Required
                        </span>
                      </div>
                      <p className="text-xs text-[#737987] mt-0.5">
                        {desktopPerm === "denied"
                          ? "Notifications are blocked in your browser site settings. Allow Notifications and Sound for this site."
                          : "Locked On — popout alerts and browser notification sounds are always enabled and cannot be turned off."}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 gap-1.5 text-xs"
                      onClick={async () => {
                        const state = await unlockBrowserSound(true);
                        if (state === "running") {
                          toast.success("Browser alert sound is active");
                        } else {
                          toast.error(
                            "Sound is blocked by your browser site settings. Allow Sound for this site."
                          );
                        }
                      }}
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                      Test Sound
                    </Button>
                    <Switch
                      checked={notificationsEnabled && desktopPerm !== "denied"}
                      disabled={desktopPerm === "granted" || desktopPerm === "denied"}
                      onCheckedChange={handleToggleNotifications}
                      aria-label="Desktop popouts and browser sound (required)"
                    />
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="profile">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Live Workspace Identity Preview */}
            <Card className="lg:col-span-4 overflow-hidden">
              <CardContent className="p-6 flex flex-col items-center text-center">
                <div className="relative mb-4">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-3 rounded-full bg-[#B55E27]/[0.08] dark:bg-[#E29763]/[0.10] blur-xl"
                  />
                  <UserAvatar
                    name={name || user.name}
                    avatarUrl={avatarUrl || null}
                    size="lg"
                    className="relative h-16 w-16 text-lg ring-2 ring-[#EAECF0] dark:ring-white/[0.10]"
                  />
                </div>
                <p className="text-[16px] font-semibold tracking-tight text-[#20232B]">
                  {name || user.name}
                </p>
                <p className="mt-0.5 text-xs text-[#737987]">
                  {designation || "No designation set"}
                </p>
                <div className="mt-3">
                  <RoleBadge role={user.role} />
                </div>
                <div className="mt-5 w-full border-t border-[#EAECF0] pt-4 text-left space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-[#737987]">Work Email</span>
                    <span className="truncate font-medium text-[#20232B]">
                      {user.email}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-[#737987]">Account</span>
                    <span className="inline-flex items-center gap-1.5 font-medium text-emerald-600 dark:text-emerald-400">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                      Active
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Profile Form Fields */}
            <Card className="lg:col-span-8">
              <CardHeader>
                <CardTitle>Personal Profile</CardTitle>
                <CardDescription>
                  Update how your name and title appear across projects, tasks,
                  and comments.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSaveProfile} className="space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="prof-name">Full Name</Label>
                      <Input
                        id="prof-name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="prof-desig">Designation</Label>
                      <Input
                        id="prof-desig"
                        value={designation}
                        onChange={(e) => setDesignation(e.target.value)}
                        placeholder="e.g., Senior Frontend Engineer"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label>Work Email</Label>
                    <Input
                      value={user.email}
                      disabled
                      className="bg-[#F7F8FA]"
                    />
                  </div>

                  {/* Avatar Picker (Google Profile Photo + Presets) */}
                  <div className="space-y-2.5 pt-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-[12.5px] font-medium text-[#20232B]">
                          Profile Avatar
                        </p>
                        <p className="text-[11.5px] text-[#737987]">
                          {googlePhotoUrl
                            ? "Use your Google account photo or pick an avatar preset below."
                            : "Choose an avatar preset below or shuffle for new variations."}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={shuffleDiceBearAvatar}
                          className="h-8 px-3 text-xs"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          Shuffle
                        </Button>
                        {googlePhotoUrl && avatarUrl !== googlePhotoUrl && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setAvatarUrl(googlePhotoUrl);
                              setAvatarVariant(0);
                            }}
                            className="h-8 px-2.5 text-xs"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Use Google Photo
                          </Button>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      {googlePhotoUrl && (
                        <button
                          type="button"
                          title="Google profile photo"
                          aria-label="Use Google profile photo"
                          onClick={() => setAvatarUrl(googlePhotoUrl)}
                          className={`group relative rounded-full p-0.5 transition-all duration-150 focus:outline-none ${
                            avatarUrl === googlePhotoUrl
                              ? "ring-2 ring-[#B55E27] dark:ring-[#E29763] scale-105 shadow-[0_4px_14px_-4px_rgba(181,94,39,0.45)]"
                              : "ring-1 ring-[#D5DCE6] dark:ring-white/[0.12] hover:ring-[#B55E27]/60 dark:hover:ring-[#E29763]/60 hover:scale-105"
                          }`}
                        >
                          <img
                            src={googlePhotoUrl}
                            alt="Google profile"
                            referrerPolicy="no-referrer"
                            className="h-10 w-10 rounded-full object-cover bg-[#F3F4F6] dark:bg-[#191B21]"
                          />
                          <span
                            aria-hidden="true"
                            className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full border border-white bg-white text-[9px] font-bold text-[#4285F4] shadow-sm dark:border-[#13151A] dark:bg-[#1E2128]"
                          >
                            G
                          </span>
                        </button>
                      )}
                      {DICEBEAR_STYLES.map((style, idx) => {
                        const previewSeed =
                          avatarVariant === 0
                            ? name || user.name || user.email
                            : `${name || user.name || user.email}-${avatarVariant}`;
                        const previewUrl = getDiceBearAvatarUrl(
                          previewSeed,
                          style.id
                        );
                        const isSelected = avatarUrl === previewUrl;
                        return (
                          <button
                            key={style.id}
                            type="button"
                            aria-label={`Select avatar preset ${idx + 1}`}
                            onClick={() => selectDiceBearStyle(style.id)}
                            className={`group relative rounded-full p-0.5 transition-all duration-150 focus:outline-none ${
                              isSelected
                                ? "ring-2 ring-[#B55E27] dark:ring-[#E29763] scale-105 shadow-[0_4px_14px_-4px_rgba(181,94,39,0.45)]"
                                : "ring-1 ring-[#D5DCE6] dark:ring-white/[0.12] hover:ring-[#B55E27]/60 dark:hover:ring-[#E29763]/60 hover:scale-105"
                            }`}
                          >
                            <img
                              src={previewUrl}
                              alt=""
                              className="h-10 w-10 rounded-full object-cover bg-[#F3F4F6] dark:bg-[#191B21]"
                            />
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex items-center justify-end border-t border-[#EAECF0] pt-4">
                    <Button
                      type="submit"
                      disabled={savingProfile || !hasProfileChanges}
                    >
                      {savingProfile && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      )}
                      Save Profile
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="security">
          <Card data-kubai-trigger>
            <CardHeader>
              <div className="flex items-center gap-3">
                <span className="dm-well flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#EAECF0] bg-[#F7F8FA]">
                  <LayeredShieldCheck
                    size={24}
                    className="h-6 w-6 text-[#B55E27] dark:text-[#E8A677]"
                  />
                </span>
                <div>
                  <CardTitle>Google OAuth 2.0 Authentication</CardTitle>
                  <CardDescription>
                    Your workspace uses Google single sign-on (SSO) and
                    administrator role approval.
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="text-xs text-[#525866]">
              <div className="dm-well flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-[20px] border border-[#EAECF0] bg-[#F7F8FA] p-4">
                <div className="space-y-1">
                  <p className="font-semibold text-[#20232B]">
                    Connected Google Account: {user.email}
                  </p>
                  <p className="text-[#737987] leading-relaxed">
                    Password authentication is disabled for this organization.
                    Manage your 2-Step Verification and security settings
                    directly in your Google Account.
                  </p>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1.5 self-start sm:self-center rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-medium text-emerald-700">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  SSO Verified
                </span>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {isAdmin && (
          <TabsContent value="departments" className="space-y-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>Company Departments</CardTitle>
                  <CardDescription>
                    Create, rename, or remove departments and organize members.
                  </CardDescription>
                </div>
                <Link
                  href="/departments"
                  className="dm-pill inline-flex h-8 items-center gap-1.5 rounded-full border border-[#EAECF0] bg-[#F7F8FA] px-3.5 text-xs font-medium text-[#20232B] hover:bg-[#FBF2EC] hover:text-[#9E4F1E]"
                >
                  Full Department Manager
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </CardHeader>
              <CardContent className="space-y-4">
                <form
                  onSubmit={handleAddDepartment}
                  className="flex flex-col sm:flex-row gap-2.5"
                >
                  <Input
                    value={deptName}
                    onChange={(e) => setDeptName(e.target.value)}
                    placeholder="Department name (e.g., SEO)"
                    className="sm:w-56"
                  />
                  <Input
                    value={deptDesc}
                    onChange={(e) => setDeptDesc(e.target.value)}
                    placeholder="Short description (optional)"
                    className="flex-1"
                  />
                  <Button type="submit" disabled={savingDept || !deptName.trim()}>
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </Button>
                </form>

                <div className="divide-y divide-[#EAECF0] rounded-lg border border-[#EAECF0]">
                  {departments.map((d) => {
                    const isEditing = editingDeptId === d.id;
                    return (
                      <div
                        key={d.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3"
                      >
                        {isEditing ? (
                          <div className="flex flex-1 flex-col sm:flex-row gap-2">
                            <Input
                              value={editDeptName}
                              onChange={(e) => setEditDeptName(e.target.value)}
                              className="h-8 sm:w-48 text-xs"
                              placeholder="Department name"
                            />
                            <Input
                              value={editDeptDesc}
                              onChange={(e) => setEditDeptDesc(e.target.value)}
                              className="h-8 flex-1 text-xs"
                              placeholder="Description"
                            />
                            <div className="flex items-center gap-1">
                              <Button
                                type="button"
                                size="sm"
                                className="h-8 px-2.5"
                                disabled={
                                  savingDept ||
                                  !editDeptName.trim() ||
                                  (editDeptName.trim() === d.name.trim() &&
                                    (editDeptDesc.trim() || null) ===
                                      (d.description?.trim() || null))
                                }
                                onClick={() => handleUpdateDept(d.id)}
                              >
                                <Check className="h-3.5 w-3.5" />
                                Save
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                onClick={() => setEditingDeptId(null)}
                              >
                                <X className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div>
                              <p className="text-[13px] font-medium text-[#20232B]">
                                {d.name}
                              </p>
                              <p className="text-xs text-[#737987]">
                                {d.description || "No description"} ·{" "}
                                {d._count.users} members
                              </p>
                            </div>
                            <div className="flex items-center gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-[#737987]"
                                onClick={() => {
                                  setEditingDeptId(d.id);
                                  setEditDeptName(d.name);
                                  setEditDeptDesc(d.description || "");
                                }}
                                title="Edit department"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-[#737987] hover:text-red-600 hover:bg-red-50"
                                onClick={() => handleDeleteDept(d.id)}
                                title="Delete department"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {canManageTags && (
          <TabsContent value="tags" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Workspace Task Tags</CardTitle>
                <CardDescription>
                  Reusable color-coded labels for categorizing tasks across projects.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <form
                  onSubmit={handleAddTag}
                  className="flex flex-wrap items-center gap-2.5"
                >
                  <Input
                    value={tagName}
                    onChange={(e) => setTagName(e.target.value)}
                    placeholder="Tag name (e.g., Infrastructure)"
                    className="w-60"
                  />
                  <input
                    type="color"
                    value={tagColor}
                    onChange={(e) => setTagColor(e.target.value)}
                    className="h-9 w-11 cursor-pointer rounded-md border border-[#E2E6EE] bg-white p-1"
                  />
                  <Button type="submit" disabled={savingTag || !tagName.trim()}>
                    <Plus className="h-3.5 w-3.5" />
                    Add Tag
                  </Button>
                </form>

                <div className="flex flex-wrap gap-2">
                  {tags.map((t) => (
                    <div
                      key={t.id}
                      className="dm-pill inline-flex items-center gap-2 rounded-full border border-[#EAECF0] bg-[#F7F8FA] px-3.5 py-1.5 text-xs font-medium text-[#20232B]"
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: t.color }}
                      />
                      <span>{t.name}</span>
                      <span className="text-[11px] text-[#9CA3AF]">
                        ({t._count.tasks})
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteTag(t.id)}
                        className="ml-1 text-[#9CA3AF] hover:text-red-600"
                        title="Delete tag"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        )}
        {isAdmin && (
          <TabsContent value="holidays" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-[#B55E27] dark:text-[#E29763]" />
                  Office Holidays &amp; Streak Protection
                </CardTitle>
                <CardDescription>
                  Saturdays are automatically treated as office holidays. Add
                  manual holidays (festivals, company off-days, closures) so
                  employees never lose their overall or project streaks.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="dm-well rounded-2xl border border-sky-200/80 bg-sky-50/70 px-4 py-3 text-xs text-sky-900 dark:border-sky-500/25 dark:bg-sky-950/30 dark:text-sky-200">
                  <strong>Automatic Weekly Holiday:</strong> Every{" "}
                  <strong>Saturday</strong> and all manual holiday dates below
                  preserve active streaks automatically (they pause streak
                  expiry without breaking continuity).
                </div>

                <form
                  onSubmit={handleAddHoliday}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center"
                >
                  <div className="sm:col-span-4">
                    <DatePicker
                      value={holidayDate}
                      onChange={setHolidayDate}
                      placeholder="Select holiday date"
                    />
                  </div>
                  <div className="sm:col-span-6">
                    <Input
                      value={holidayName}
                      maxLength={120}
                      onChange={(e) => setHolidayName(e.target.value)}
                      placeholder="Holiday name (e.g., Dashain Break, New Year)"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <Button
                      type="submit"
                      className="w-full"
                      disabled={
                        savingHoliday || !holidayDate || !holidayName.trim()
                      }
                    >
                      {savingHoliday ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Plus className="h-3.5 w-3.5" />
                      )}
                      Add Holiday
                    </Button>
                  </div>
                </form>

                {holidayList.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#E2E6EE] dark:border-white/[0.1] py-6 text-center text-xs text-[#737987]">
                    No manual office holidays added yet. Saturdays are already
                    protected automatically.
                  </div>
                ) : (
                  <div className="divide-y divide-[#EAECF0] rounded-2xl border border-[#EAECF0] dark:divide-white/[0.06] dark:border-white/[0.08]">
                    {holidayList.map((h) => {
                      const todayIso = getServerTodayStr();
                      const [y, m, d] = h.date.split("-").map(Number);
                      const formatted =
                        y && m && d
                          ? new Intl.DateTimeFormat("en-US", {
                              weekday: "short",
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                            }).format(new Date(y, m - 1, d))
                          : h.date;
                      const isToday = h.date === todayIso;
                      const isUpcoming = h.date > todayIso;
                      return (
                        <div
                          key={h.id}
                          className="flex items-center justify-between gap-3 px-4 py-3"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-[13px] font-medium text-[#20232B] dark:text-[#F4F6FA]">
                                {h.name}
                              </p>
                              <span
                                className={
                                  isToday
                                    ? "rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300"
                                    : isUpcoming
                                    ? "rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300"
                                    : "rounded-full bg-[#F3F4F6] px-2 py-0.5 text-[10px] font-medium text-[#737987] dark:bg-white/[0.06] dark:text-[#9CA3AF]"
                                }
                              >
                                {isToday
                                  ? "Today"
                                  : isUpcoming
                                  ? "Upcoming"
                                  : "Past"}
                              </span>
                            </div>
                            <p className="text-xs text-[#737987] mt-0.5">
                              {formatted} ·{" "}
                              <span className="font-mono text-[11px]">
                                {h.date}
                              </span>
                            </p>
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            disabled={deletingHolidayId === h.id}
                            className="h-7 w-7 text-[#737987] hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 shrink-0"
                            onClick={() => handleDeleteHoliday(h.id)}
                            title="Remove holiday"
                          >
                            {deletingHolidayId === h.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="h-3.5 w-3.5" />
                            )}
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
