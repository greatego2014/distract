import { useState, useEffect, useCallback, useMemo, memo } from "react";
import {
  getBlockedSites,
  updateBlockedSite,
  getStats,
  getSettings,
  getSchedules,
  saveSettings,
  addSchedule,
  updateSchedule,
  deleteSchedule,
  pauseSite,
  resumeSite,
  setGlobalStrictMode,
  isSitePaused,
  isScheduleActive,
  shouldUseStrictMode,
  type BlockedSite,
  type SiteStats,
  type Settings,
  type UnlockMethod,
  type PatternRule,
  type Schedule,
} from "@/lib/storage";
import { DEFAULT_AUTO_RELOCK } from "@/lib/consts";
import {
  CHALLENGES,
  getDefaultChallengeSettings,
  type ChallengeSettingsMap,
} from "@/components/challenges";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  IconPlus,
  IconTrash,
  IconPlayerPause,
  IconPlayerPlay,
  IconChartBar,
  IconSettings,
  IconArrowLeft,
  IconRefresh,
  IconEdit,
  IconCheck,
  IconX,
  IconWorld,
  IconClockHour5Filled,
  IconCalendarTime,
  IconLock,
} from "@tabler/icons-react";

type View = "main" | "add" | "edit" | "stats" | "settings" | "schedules";

const PatternRuleItem = memo(function PatternRuleItem({
  rule,
  onUpdate,
  onDelete,
  canDelete,
}: {
  rule: PatternRule;
  onUpdate: (updates: Partial<PatternRule>) => void;
  onDelete: () => void;
  canDelete: boolean;
}) {
  return (
    <div className="flex items-center gap-2">
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={() => onUpdate({ allow: !rule.allow })}
        className={
          rule.allow
            ? "text-green-500 hover:text-green-400"
            : "text-destructive hover:text-destructive/80"
        }
      >
        {rule.allow ? (
          <IconCheck className="size-4" />
        ) : (
          <IconX className="size-4" />
        )}
      </Button>
      <Input
        value={rule.pattern}
        onChange={(e) => onUpdate({ pattern: e.target.value })}
        placeholder="domain.com or path"
        className="flex-1 font-mono text-sm"
      />
      {canDelete && (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={onDelete}
          className="text-muted-foreground hover:text-destructive"
        >
          <IconTrash className="size-4" />
        </Button>
      )}
    </div>
  );
});

const ScheduleItem = memo(function ScheduleItem({
  schedule,
  onEdit,
  onDelete,
  onToggle,
}: {
  schedule: Schedule;
  onEdit: (schedule: Schedule) => void;
  onDelete: (id: string) => void;
  onToggle: (id: string, enabled: boolean) => void;
}) {
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const activeDays = schedule.days.map((d) => days[d]).join(", ");
  const isActive = isScheduleActive(schedule);

  return (
    <div
      className={`p-3 rounded-lg transition-all ${
        schedule.enabled ? "bg-muted/40" : "bg-muted/20 opacity-60"
      }`}
    >
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <span className="font-medium text-sm">{schedule.name}</span>
          {isActive && (
            <Badge variant="outline" className="text-xs text-green-500 border-green-500/50">
              Active Now
            </Badge>
          )}
          {schedule.strictMode && (
             <IconLock className="size-3 text-amber-500" />
          )}
        </div>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon-sm" onClick={() => onEdit(schedule)}>
            <IconEdit className="size-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => onToggle(schedule.id, !schedule.enabled)}
          >
            {schedule.enabled ? (
              <IconPlayerPause className="size-4" />
            ) : (
              <IconPlayerPlay className="size-4" />
            )}
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => onDelete(schedule.id)}
            className="text-destructive hover:text-destructive"
          >
            <IconTrash className="size-4" />
          </Button>
        </div>
      </div>
      <div className="text-xs text-muted-foreground">
        <div>{activeDays}</div>
        <div>
          {schedule.startTime} - {schedule.endTime}
        </div>
      </div>
    </div>
  );
});

const SiteItem = memo(function SiteItem({
  site,
  schedules,
  onToggle,
  onEdit,
  onDelete,
  onPause,
  onResume,
}: {
  site: BlockedSite;
  schedules: Schedule[];
  onToggle: (id: string, enabled: boolean) => void;
  onEdit: (site: BlockedSite) => void;
  onDelete: (id: string) => void;
  onPause: (id: string, minutes: number) => void;
  onResume: (id: string) => void;
}) {
  const blockRules = site.rules.filter((r) => !r.allow);
  const allowRules = site.rules.filter((r) => r.allow);
  const challenge = CHALLENGES[site.unlockMethod];

  const settingsSummary = useMemo(() => {
    const settings = site.challengeSettings;
    const parts: string[] = [];
    for (const [key, opt] of Object.entries(challenge.options)) {
      const value = settings[key as keyof typeof settings];
      if (value !== undefined) {
        parts.push(`${value}${key === "duration" ? "s" : ""}`);
      }
    }
    return parts.length > 0 ? parts.join(", ") : null;
  }, [site.challengeSettings, challenge.options]);

  const scheduleName = useMemo(() => {
    if (!site.scheduleId) return "Always Blocked";
    const s = schedules.find(sch => sch.id === site.scheduleId);
    return s ? s.name : "Unknown Schedule";
  }, [site.scheduleId, schedules]);

  const isPaused = isSitePaused(site);
  const pauseRemaining = isPaused && site.pauseUntil
    ? Math.ceil((site.pauseUntil - Date.now()) / 60000)
    : 0;

  return (
    <div
      className={`group p-3 rounded-lg transition-all ${
        site.enabled ? "bg-muted/40" : "bg-muted/20 opacity-60"
      }`}
    >
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-medium text-sm truncate">{site.name}</span>
          <Badge
            variant={site.enabled ? "default" : "secondary"}
            className="text-xs shrink-0"
          >
            {challenge.label}
          </Badge>
          {isPaused && (
             <Badge variant="outline" className="text-xs border-amber-500 text-amber-500">
                Paused {pauseRemaining}m
             </Badge>
          )}
        </div>
        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          {isPaused ? (
            <Button variant="ghost" size="icon-sm" onClick={() => onResume(site.id)}>
              <IconPlayerPlay className="size-4" />
            </Button>
          ) : (
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon-sm">
                        <IconPlayerPause className="size-4" />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => onPause(site.id, 15)}>Pause 15m</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onPause(site.id, 30)}>Pause 30m</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onPause(site.id, 60)}>Pause 1h</DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
          )}

          <Button variant="ghost" size="icon-sm" onClick={() => onEdit(site)}>
            <IconEdit className="size-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => onToggle(site.id, !site.enabled)}
          >
             {/* Toggle enable/disable is different from pause. Disable = off completely. */}
             <div className={site.enabled ? "text-primary" : "text-muted-foreground"}>
                 <IconCheck className={`size-4 ${!site.enabled && "opacity-50"}`} />
             </div>
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => onDelete(site.id)}
            className="text-destructive hover:text-destructive"
          >
            <IconTrash className="size-4" />
          </Button>
        </div>
      </div>

      <div className="space-y-1">
        {blockRules.map((rule, i) => (
          <div key={i} className="flex items-center gap-1.5 text-xs">
            <IconX className="size-3 text-destructive shrink-0" />
            <code className="text-muted-foreground truncate">
              {rule.pattern}
            </code>
          </div>
        ))}
        {allowRules.map((rule, i) => (
          <div key={i} className="flex items-center gap-1.5 text-xs">
            <IconCheck className="size-3 text-green-500 shrink-0" />
            <code className="text-muted-foreground truncate">
              {rule.pattern}
            </code>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-3 mt-2 text-xs text-muted-foreground">
        <span className="flex items-center gap-1">
            <IconCalendarTime className="size-3" />
            {scheduleName}
        </span>
        {settingsSummary && <span>{settingsSummary} to unlock</span>}
        {site.autoRelockAfter && (
          <span className="flex items-center gap-1">
            <IconRefresh className="size-3" />
            {site.autoRelockAfter}m relock
          </span>
        )}
      </div>
    </div>
  );
});

const StatItem = memo(function StatItem({
  stat,
  site,
}: {
  stat: SiteStats;
  site: BlockedSite | undefined;
}) {
  const passRate =
    stat.visitCount > 0
      ? Math.round((stat.passedCount / stat.visitCount) * 100)
      : 0;

  return (
    <div className="p-3 rounded-lg bg-muted/30">
      <div className="flex items-center justify-between mb-2">
        <span className="text-sm font-medium">{site?.name || "Unknown"}</span>
      </div>
      <div className="grid grid-cols-3 gap-2 text-center">
        <div>
          <div className="text-lg font-bold text-primary">
            {stat.visitCount}
          </div>
          <div className="text-xs text-muted-foreground">Visits</div>
        </div>
        <div>
          <div className="text-lg font-bold text-chart-2">{passRate}%</div>
          <div className="text-xs text-muted-foreground">Pass Rate</div>
        </div>
        <div>
          <div className="text-lg font-bold text-chart-3">
            {(() => {
              const ms = stat.timeSpentMs;
              const seconds = Math.floor(ms / 1000);
              const minutes = Math.floor(seconds / 60);
              const hours = Math.floor(minutes / 60);

              if (hours > 0) {
                return `${hours}h ${minutes % 60}m`;
              }
              if (minutes > 0) {
                return `${minutes}m ${seconds % 60}s`;
              }
              return `${seconds}s`;
            })()}
          </div>
          <div className="text-xs text-muted-foreground">Time Wasted</div>
        </div>
      </div>
    </div>
  );
});

export default function App() {
  const [view, setView] = useState<View>("main");
  const [sites, setSites] = useState<BlockedSite[]>([]);
  const [stats, setStats] = useState<SiteStats[]>([]);
  const [settings, setSettings] = useState<Settings>({
      statsEnabled: true,
      logsEnabled: true,
      maxLogEntries: 100,
      globalStrictMode: false,
      strictModeUntil: null,
  });
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingSite, setEditingSite] = useState<BlockedSite | null>(null);

  // Form State for Site
  const [formName, setFormName] = useState("");
  const [formRules, setFormRules] = useState<PatternRule[]>([
    { pattern: "", allow: false },
  ]);
  const [formMethod, setFormMethod] = useState<UnlockMethod>("timer");
  const [formChallengeSettings, setFormChallengeSettings] = useState<
    ChallengeSettingsMap[UnlockMethod]
  >(() => getDefaultChallengeSettings("timer"));
  const [formAutoRelock, setFormAutoRelock] = useState(
    String(DEFAULT_AUTO_RELOCK)
  );
  const [formScheduleId, setFormScheduleId] = useState<string | null>(null);

  // Form State for Schedule
  const [editingSchedule, setEditingSchedule] = useState<Schedule | null>(null);
  const [schedFormName, setSchedFormName] = useState("");
  const [schedFormDays, setSchedFormDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [schedFormStart, setSchedFormStart] = useState("09:00");
  const [schedFormEnd, setSchedFormEnd] = useState("17:00");
  const [schedFormStrict, setSchedFormStrict] = useState(false);


  const loadData = useCallback(async () => {
    const [loadedSites, loadedStats, loadedSettings, loadedSchedules] = await Promise.all([
      getBlockedSites(),
      getStats(),
      getSettings(),
      getSchedules(),
    ]);
    setSites(loadedSites);
    setStats(loadedStats);
    setSettings(loadedSettings);
    setSchedules(loadedSchedules);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
    // Refresh periodically for timers
    const interval = setInterval(loadData, 60000);
    return () => clearInterval(interval);
  }, [loadData]);

  const resetForm = useCallback(() => {
    setFormName("");
    setFormRules([{ pattern: "", allow: false }]);
    setFormMethod("timer");
    setFormChallengeSettings(getDefaultChallengeSettings("timer"));
    setFormAutoRelock(String(DEFAULT_AUTO_RELOCK));
    setFormScheduleId(null);
    setEditingSite(null);
  }, []);

  const resetScheduleForm = useCallback(() => {
    setSchedFormName("");
    setSchedFormDays([1, 2, 3, 4, 5]);
    setSchedFormStart("09:00");
    setSchedFormEnd("17:00");
    setSchedFormStrict(false);
    setEditingSchedule(null);
  }, []);

  const handleAddCurrentSite = useCallback(async () => {
    try {
      const result = await browser.runtime.sendMessage({
        type: "GET_CURRENT_TAB_URL",
      });
      if (result.domain) {
        setFormRules((rules) => {
          if (rules.length === 1 && !rules[0].pattern) {
            return [{ pattern: result.domain, allow: false }];
          }
          return [...rules, { pattern: result.domain, allow: false }];
        });
        if (!formName) {
          setFormName(result.domain);
        }
      }
    } catch (error) {
      console.error("Failed to get current tab URL:", error);
    }
  }, [formName]);

  const handleSaveSite = useCallback(async () => {
    const validRules = formRules.filter((r) => r.pattern.trim());
    if (!formName.trim() || validRules.length === 0) return;

    const siteData = {
      name: formName.trim(),
      rules: validRules.map((r) => ({ ...r, pattern: r.pattern.trim() })),
      unlockMethod: formMethod,
      challengeSettings: formChallengeSettings,
      autoRelockAfter: formAutoRelock ? parseInt(formAutoRelock) : null,
      enabled: true,
      scheduleId: formScheduleId === "null" ? null : formScheduleId,
      pauseUntil: editingSite?.pauseUntil ?? null, // Preserve pause state
    };

    if (editingSite) {
      await updateBlockedSite(editingSite.id, siteData);
    } else {
      const sites = await getBlockedSites();
      const newSite = {
        ...siteData,
        id: Math.random().toString(36).substring(2, 10),
        createdAt: Date.now(),
        pauseUntil: null,
      };
      sites.push(newSite);
      await browser.storage.local.set({ ["blockedSites"]: sites });
    }

    resetForm();
    setView("main");
    loadData();
  }, [
    formName,
    formRules,
    formMethod,
    formChallengeSettings,
    formAutoRelock,
    formScheduleId,
    editingSite,
    resetForm,
    loadData,
  ]);

  const handleEditSite = useCallback((site: BlockedSite) => {
    setEditingSite(site);
    setFormName(site.name);
    setFormRules(
      site.rules.length > 0 ? site.rules : [{ pattern: "", allow: false }]
    );
    setFormMethod(site.unlockMethod);
    setFormChallengeSettings(
      site.challengeSettings ?? getDefaultChallengeSettings(site.unlockMethod)
    );
    setFormAutoRelock(site.autoRelockAfter ? String(site.autoRelockAfter) : "");
    setFormScheduleId(site.scheduleId);
    setView("edit");
  }, []);

  const handleToggleSite = useCallback(
    async (id: string, enabled: boolean) => {
      await updateBlockedSite(id, { enabled });
      loadData();
    },
    [loadData]
  );

  const handleDeleteSite = useCallback(
    async (id: string) => {
      const sites = await getBlockedSites();
      await browser.storage.local.set({
        ["blockedSites"]: sites.filter((s) => s.id !== id),
      });
      loadData();
    },
    [loadData]
  );

  const handlePauseSite = useCallback(async (id: string, minutes: number) => {
      await pauseSite(id, minutes);
      loadData();
  }, [loadData]);

  const handleResumeSite = useCallback(async (id: string) => {
      await resumeSite(id);
      loadData();
  }, [loadData]);


  // Stats Handlers
  const handleToggleStats = useCallback(async () => {
    const newSettings = { ...settings, statsEnabled: !settings.statsEnabled };
    await saveSettings(newSettings);
    setSettings(newSettings);
  }, [settings]);

  const handleClearStats = useCallback(async () => {
    await browser.storage.local.set({ ["stats"]: [] });
    loadData();
  }, [loadData]);

  // Global Strict Mode Handler
  const handleToggleGlobalStrictMode = useCallback(async () => {
      // For now simple toggle, could add duration dialog later
      await setGlobalStrictMode(!settings.globalStrictMode, settings.globalStrictMode ? undefined : 60);
      loadData();
  }, [settings, loadData]);


  // Rules Handlers
  const handleAddRule = useCallback(() => {
    setFormRules((rules) => [...rules, { pattern: "", allow: false }]);
  }, []);

  const handleUpdateRule = useCallback(
    (index: number, updates: Partial<PatternRule>) => {
      setFormRules((rules) =>
        rules.map((r, i) => (i === index ? { ...r, ...updates } : r))
      );
    },
    []
  );

  const handleDeleteRule = useCallback((index: number) => {
    setFormRules((rules) => rules.filter((_, i) => i !== index));
  }, []);

  const handleBackToMain = useCallback(() => {
    resetForm();
    resetScheduleForm();
    setView("main");
  }, [resetForm, resetScheduleForm]);

  // Schedule Handlers
  const handleSaveSchedule = useCallback(async () => {
      if (!schedFormName.trim()) return;

      const scheduleData = {
          name: schedFormName,
          days: schedFormDays,
          startTime: schedFormStart,
          endTime: schedFormEnd,
          strictMode: schedFormStrict,
          enabled: true
      };

      if (editingSchedule) {
          await updateSchedule(editingSchedule.id, scheduleData);
      } else {
          await addSchedule(scheduleData);
      }
      resetScheduleForm();
      setView("schedules");
      loadData();
  }, [schedFormName, schedFormDays, schedFormStart, schedFormEnd, schedFormStrict, editingSchedule, resetScheduleForm, loadData]);

  const handleEditSchedule = useCallback((s: Schedule) => {
      setEditingSchedule(s);
      setSchedFormName(s.name);
      setSchedFormDays(s.days);
      setSchedFormStart(s.startTime);
      setSchedFormEnd(s.endTime);
      setSchedFormStrict(s.strictMode);
      setView("schedules"); // stay in schedules view but show form? No, need a sub-state or just conditionally render form
  }, []);

  const handleDeleteSchedule = useCallback(async (id: string) => {
      await deleteSchedule(id);
      // Also unbind sites using this schedule
      const sites = await getBlockedSites();
      let changed = false;
      const newSites = sites.map(s => {
          if (s.scheduleId === id) {
              changed = true;
              return { ...s, scheduleId: null };
          }
          return s;
      });
      if (changed) {
          await browser.storage.local.set({ ["blockedSites"]: newSites });
      }
      loadData();
  }, [loadData]);

  const handleToggleSchedule = useCallback(async (id: string, enabled: boolean) => {
      await updateSchedule(id, { enabled });
      loadData();
  }, [loadData]);


  const siteMap = useMemo(() => {
    return new Map(sites.map((s) => [s.id, s]));
  }, [sites]);

  const isFormValid = useMemo(() => {
    return formName.trim() && formRules.some((r) => r.pattern.trim());
  }, [formName, formRules]);

  if (loading) {
    return (
      <div className="w-[400px] h-[520px] bg-background flex items-center justify-center">
        <div className="animate-pulse text-muted-foreground">Loading...</div>
      </div>
    );
  }

  const isEditing = view === "add" || view === "edit";
  const isScheduleFormVisible = (view === "schedules" && editingSchedule !== null) || (view === "schedules" && schedFormName !== ""); // Crude way to show form

  return (
    <div className="w-[400px] h-[520px] bg-background text-foreground flex flex-col overflow-hidden dark">
      <div className="flex items-center justify-between p-4 border-b border-border/30 bg-muted/30">
        <div className="flex items-center gap-2">
          {view !== "main" && (
            <Button variant="ghost" size="icon-sm" onClick={handleBackToMain}>
              <IconArrowLeft className="size-4" />
            </Button>
          )}
          <IconClockHour5Filled className="size-5 text-primary" />
          <h1 className="text-lg font-bold tracking-tight">
            {view === "main" && "distracted"}
            {view === "add" && "Block Site"}
            {view === "edit" && "Edit Block"}
            {view === "stats" && "Statistics"}
            {view === "settings" && "Settings"}
            {view === "schedules" && "Schedules"}
          </h1>
        </div>
        {view === "main" && (
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setView("schedules")}
            >
              <IconCalendarTime className="size-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setView("stats")}
            >
              <IconChartBar className="size-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setView("settings")}
            >
              <IconSettings className="size-4" />
            </Button>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-4 scrollbar-thin">
        {view === "main" && (
          <div className="space-y-3">
            {/* Global Strict Mode Toggle (Optional Prominent Placement) */}
            {/*
            <div className="flex items-center justify-between p-2 rounded-lg bg-muted/30">
                <span className="text-sm font-medium">Global Strict Mode</span>
                <Switch checked={settings.globalStrictMode} onCheckedChange={handleToggleGlobalStrictMode} />
            </div>
            */}

            {sites.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                <IconClockHour5Filled className="size-12 mx-auto mb-3 opacity-30" />
                <p className="text-sm">No blocked sites yet</p>
                <p className="text-xs mt-1">
                  Add your first distraction to block
                </p>
              </div>
            ) : (
              sites.map((site) => (
                <SiteItem
                  key={site.id}
                  site={site}
                  schedules={schedules}
                  onToggle={handleToggleSite}
                  onEdit={handleEditSite}
                  onDelete={handleDeleteSite}
                  onPause={handlePauseSite}
                  onResume={handleResumeSite}
                />
              ))
            )}
          </div>
        )}

        {isEditing && (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">Name</Label>
              <Input
                id="name"
                placeholder="Social Media, News, etc."
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
              />
            </div>

            <div className="space-y-2">
               <Label>Schedule</Label>
               <Select
                 value={formScheduleId ?? "null"}
                 onValueChange={(val) => setFormScheduleId(val === "null" ? null : val)}
               >
                   <SelectTrigger>
                       <SelectValue placeholder="Select a schedule" />
                   </SelectTrigger>
                   <SelectContent>
                       <SelectItem value="null">Always Blocked</SelectItem>
                       {schedules.map(s => (
                           <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                       ))}
                   </SelectContent>
               </Select>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>URL Patterns</Label>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={handleAddCurrentSite}
                  className="text-xs"
                >
                  <IconWorld className="size-3" />
                  Current Site
                </Button>
              </div>
              <div className="space-y-2">
                {formRules.map((rule, index) => (
                  <PatternRuleItem
                    key={index}
                    rule={rule}
                    onUpdate={(updates) => handleUpdateRule(index, updates)}
                    onDelete={() => handleDeleteRule(index)}
                    canDelete={formRules.length > 1}
                  />
                ))}
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleAddRule}
                className="w-full"
              >
                <IconPlus className="size-4" />
                Add Pattern
              </Button>
            </div>

            <div className="space-y-2">
              <Label>Unlock Method</Label>
              <div className="grid gap-2">
                {(Object.keys(CHALLENGES) as UnlockMethod[]).map((method) => {
                  const challenge = CHALLENGES[method];
                  return (
                    <button
                      key={method}
                      type="button"
                      onClick={() => {
                        setFormMethod(method);
                        setFormChallengeSettings(
                          getDefaultChallengeSettings(method)
                        );
                      }}
                      className={`flex items-center gap-3 p-3 rounded-lg text-left transition-all ${
                        formMethod === method
                          ? "bg-primary/15"
                          : "bg-muted/30 hover:bg-muted/50"
                      }`}
                    >
                      <div
                        className={`p-2 rounded-md ${
                          formMethod === method
                            ? "bg-primary text-primary-foreground"
                            : "bg-muted/50 text-muted-foreground"
                        }`}
                      >
                        {challenge.icon}
                      </div>
                      <div>
                        <div className="font-medium text-sm">
                          {challenge.label}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {challenge.description}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {(() => {
              const challenge = CHALLENGES[formMethod];
              const optionEntries = Object.entries(challenge.options);
              if (optionEntries.length === 0) return null;

              return (
                <div className="space-y-3">
                  <Label>Challenge Options</Label>
                  <div
                    className={`grid gap-3 ${optionEntries.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}
                  >
                    {optionEntries.map(([key, opt]) => (
                      <div key={key} className="space-y-1">
                        <Label
                          htmlFor={`option-${key}`}
                          className="text-xs font-normal text-muted-foreground"
                        >
                          {(opt as { label: string }).label}
                        </Label>
                        <Input
                          id={`option-${key}`}
                          type={
                            typeof (opt as { default: unknown }).default ===
                            "number"
                              ? "number"
                              : "text"
                          }
                          min={
                            typeof (opt as { default: unknown }).default ===
                            "number"
                              ? "1"
                              : undefined
                          }
                          value={String(
                            formChallengeSettings[
                              key as keyof typeof formChallengeSettings
                            ] ?? (opt as { default: unknown }).default
                          )}
                          onChange={(e) => {
                            const value =
                              typeof (opt as { default: unknown }).default ===
                              "number"
                                ? parseInt(e.target.value) || 0
                                : e.target.value;
                            setFormChallengeSettings((prev) => ({
                              ...prev,
                              [key]: value,
                            }));
                          }}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}

            <div className="space-y-2">
              <Label htmlFor="relock">Auto-relock (minutes)</Label>
              <Input
                id="relock"
                type="number"
                min="1"
                placeholder="Never"
                value={formAutoRelock}
                onChange={(e) => setFormAutoRelock(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                How long until the site is blocked again after unlocking
              </p>
            </div>

            <Button
              onClick={handleSaveSite}
              disabled={!isFormValid}
              className="w-full"
            >
              {editingSite ? (
                <>
                  <IconCheck className="size-4" />
                  Save Changes
                </>
              ) : (
                <>
                  <IconPlus className="size-4" />
                  Add Blocked Site
                </>
              )}
            </Button>
          </div>
        )}

        {view === "stats" && (
          <div className="space-y-3">
            {!settings.statsEnabled ? (
              <Card className="bg-muted/30">
                <CardContent className="pt-4">
                  <div className="text-center text-muted-foreground">
                    <IconChartBar className="size-8 mx-auto mb-2 opacity-50" />
                    <p className="text-sm">Statistics are disabled</p>
                    <Button
                      variant="outline"
                      size="sm"
                      className="mt-3"
                      onClick={handleToggleStats}
                    >
                      Enable Statistics
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ) : stats.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                <IconChartBar className="size-12 mx-auto mb-3 opacity-30" />
                <p className="text-sm">No statistics yet</p>
                <p className="text-xs mt-1">Visit blocked sites to see data</p>
              </div>
            ) : (
              stats.map((stat) => (
                <StatItem
                  key={stat.siteId}
                  stat={stat}
                  site={siteMap.get(stat.siteId)}
                />
              ))
            )}
          </div>
        )}

        {view === "settings" && (
          <div className="space-y-4">
             <Card className="bg-muted/30">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Features</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                 <div className="flex items-center justify-between">
                  <div>
                    <div className="font-medium text-sm">Global Strict Mode</div>
                    <div className="text-xs text-muted-foreground">
                      Disable unlocks for main list
                    </div>
                  </div>
                  <Button
                    variant={settings.globalStrictMode ? "destructive" : "outline"}
                    size="sm"
                    onClick={handleToggleGlobalStrictMode}
                  >
                    {settings.globalStrictMode ? "Active" : "Inactive"}
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card className="bg-muted/30">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Privacy</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-medium text-sm">Track Statistics</div>
                    <div className="text-xs text-muted-foreground">
                      Track visits, pass rate, and time spent
                    </div>
                  </div>
                  <Button
                    variant={settings.statsEnabled ? "default" : "outline"}
                    size="sm"
                    onClick={handleToggleStats}
                  >
                    {settings.statsEnabled ? "Enabled" : "Disabled"}
                  </Button>
                </div>
                {settings.statsEnabled && stats.length > 0 && (
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={handleClearStats}
                    className="w-full"
                  >
                    <IconTrash className="size-4" />
                    Clear All Statistics
                  </Button>
                )}
              </CardContent>
            </Card>

            <Card className="bg-muted/30">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">About</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-xs text-muted-foreground">
                  distracted helps you stay focused by blocking distracting
                  websites. All data is stored locally and never leaves your
                  device.
                </p>
              </CardContent>
            </Card>
          </div>
        )}

        {view === "schedules" && !editingSchedule && !schedFormName && (
             <div className="space-y-3">
                <Button className="w-full" onClick={() => setSchedFormName("New Schedule")}>
                     <IconPlus className="size-4" /> Create Schedule
                </Button>
                {schedules.map(s => (
                    <ScheduleItem
                        key={s.id}
                        schedule={s}
                        onEdit={handleEditSchedule}
                        onDelete={handleDeleteSchedule}
                        onToggle={handleToggleSchedule}
                    />
                ))}
             </div>
        )}

        {(view === "schedules" && (editingSchedule || schedFormName)) && (
            <div className="space-y-4">
                <div className="space-y-2">
                    <Label>Schedule Name</Label>
                    <Input value={schedFormName} onChange={e => setSchedFormName(e.target.value)} placeholder="Work Hours" />
                </div>

                <div className="space-y-2">
                    <Label>Days</Label>
                    <div className="flex gap-1 justify-between">
                        {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
                             <Button
                                key={i}
                                variant={schedFormDays.includes(i) ? "default" : "outline"}
                                size="sm"
                                className="w-8 h-8 p-0"
                                onClick={() => {
                                    if (schedFormDays.includes(i)) setSchedFormDays(schedFormDays.filter(d => d !== i));
                                    else setSchedFormDays([...schedFormDays, i]);
                                }}
                             >
                                 {d}
                             </Button>
                        ))}
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-2">
                        <Label>Start Time</Label>
                        <Input type="time" value={schedFormStart} onChange={e => setSchedFormStart(e.target.value)} />
                    </div>
                     <div className="space-y-2">
                        <Label>End Time</Label>
                        <Input type="time" value={schedFormEnd} onChange={e => setSchedFormEnd(e.target.value)} />
                    </div>
                </div>

                 <div className="flex items-center space-x-2">
                    <Checkbox id="strict" checked={schedFormStrict} onCheckedChange={(c) => setSchedFormStrict(!!c)} />
                    <Label htmlFor="strict">Strict Mode (Disable Unlocks)</Label>
                </div>

                <div className="flex gap-2">
                    <Button variant="outline" className="flex-1" onClick={() => { resetScheduleForm(); setView("schedules"); }}>Cancel</Button>
                    <Button className="flex-1" onClick={handleSaveSchedule}>Save</Button>
                </div>
            </div>
        )}

      </div>

      {view === "main" && (
        <div className="p-4 border-t border-border/30 bg-muted/20">
          <Button onClick={() => setView("add")} className="w-full">
            <IconPlus className="size-4" />
            Block a Website
          </Button>
        </div>
      )}
    </div>
  );
}
