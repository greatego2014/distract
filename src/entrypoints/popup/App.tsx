import { useState, useEffect, useCallback, useMemo, memo } from "react";
import {
  getBlockedSites,
  addBlockedSite,
  updateBlockedSite,
  deleteBlockedSite,
  getStats,
  getSettings,
  saveSettings,
  clearStats,
  formatDuration,
  DEFAULT_AUTO_RELOCK,
  getUnlockLogs,
  clearUnlockLogs,
  getSchedules,
  addSchedule,
  updateSchedule,
  deleteSchedule,
  pauseSite,
  resumeSite,
  setGlobalStrictMode,
  isSitePaused,
  type BlockedSite,
  type SiteStats,
  type Settings,
  type UnlockMethod,
  type PatternRule,
  type UnlockLogEntry,
  type Schedule,
} from "@/lib/storage";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  IconPlus,
  IconTrash,
  IconPlayerPause,
  IconPlayerPlay,
  IconChartBar,
  IconSettings,
  IconShieldLock,
  IconArrowLeft,
  IconHandStop,
  IconClock,
  IconKeyboard,
  IconRefresh,
  IconEdit,
  IconCheck,
  IconX,
  IconWorld,
  IconHistory,
  IconCalendarEvent,
} from "@tabler/icons-react";

type View = "main" | "add" | "edit" | "stats" | "settings" | "logs" | "schedules" | "addSchedule" | "editSchedule";

const UNLOCK_METHOD_INFO: Record<
  UnlockMethod,
  { label: string; icon: React.ReactNode; description: string }
> = {
  timer: {
    label: "Wait Timer",
    icon: <IconClock className="size-4" />,
    description: "Wait for a countdown to finish",
  },
  hold: {
    label: "Hold Button",
    icon: <IconHandStop className="size-4" />,
    description: "Hold a button continuously",
  },
  type: {
    label: "Type Text",
    icon: <IconKeyboard className="size-4" />,
    description: "Type a random UUID (no copy/paste)",
  },
};

// Pattern Rule Editor Component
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
  const boundSchedule = site.scheduleId ? schedules.find((s) => s.id === site.scheduleId) : null;
  const isPaused = isSitePaused(site);
  const pauseRemaining = isPaused && site.pauseUntil ? Math.ceil((site.pauseUntil - Date.now()) / 60000) : 0;

  return (
    <div
      className={`group p-3 rounded-lg transition-all ${isPaused ? "bg-yellow-500/10 border border-yellow-500/30" :
        site.enabled ? "bg-muted/40" : "bg-muted/20 opacity-60"
        }`}
    >
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2 min-w-0 flex-wrap">
          <span className="font-medium text-sm truncate">{site.name}</span>
          <Badge
            variant={site.enabled ? "default" : "secondary"}
            className="text-xs shrink-0"
          >
            {UNLOCK_METHOD_INFO[site.unlockMethod].label}
          </Badge>
          {boundSchedule ? (
            <Badge variant="outline" className="text-xs shrink-0">
              📅 {boundSchedule.name}
            </Badge>
          ) : (
            <Badge variant="secondary" className="text-xs shrink-0">
              Main List
            </Badge>
          )}
          {isPaused && (
            <Badge variant="outline" className="text-xs shrink-0 text-yellow-600">
              ⏸ {pauseRemaining}m left
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          <Button variant="ghost" size="icon-sm" onClick={() => onEdit(site)}>
            <IconEdit className="size-4" />
          </Button>
          {isPaused ? (
            <Button variant="ghost" size="icon-sm" onClick={() => onResume(site.id)} title="Resume">
              <IconPlayerPlay className="size-4 text-green-500" />
            </Button>
          ) : (
            <div className="relative group/pause">
              <Button variant="ghost" size="icon-sm" title="Pause">
                <IconPlayerPause className="size-4" />
              </Button>
              <div className="absolute right-0 top-full pt-1 hidden group-hover/pause:block">
                <div className="bg-popover border rounded-md shadow-lg z-10">
                  <button onClick={() => onPause(site.id, 15)} className="block w-full px-3 py-1.5 text-xs hover:bg-muted text-left whitespace-nowrap rounded-t-md">15 min</button>
                  <button onClick={() => onPause(site.id, 30)} className="block w-full px-3 py-1.5 text-xs hover:bg-muted text-left whitespace-nowrap">30 min</button>
                  <button onClick={() => onPause(site.id, 60)} className="block w-full px-3 py-1.5 text-xs hover:bg-muted text-left whitespace-nowrap">1 hour</button>
                  <div className="px-2 py-1.5 border-t flex items-center gap-1">
                    <input
                      type="number"
                      min="1"
                      placeholder="min"
                      className="w-12 h-6 text-xs px-1 rounded border bg-background"
                      onClick={(e) => e.stopPropagation()}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          const val = parseInt((e.target as HTMLInputElement).value);
                          if (val > 0) onPause(site.id, val);
                        }
                      }}
                    />
                    <span className="text-xs text-muted-foreground">custom</span>
                  </div>
                  <button onClick={() => onToggle(site.id, !site.enabled)} className="block w-full px-3 py-1.5 text-xs hover:bg-muted text-left whitespace-nowrap border-t rounded-b-md">
                    {site.enabled ? "Disable" : "Enable"}
                  </button>
                </div>
              </div>
            </div>
          )}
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
        <span>{site.unlockDuration}s to unlock</span>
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
            {formatDuration(stat.timeSpentMs)}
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
  const [logs, setLogs] = useState<UnlockLogEntry[]>([]);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [settings, setSettings] = useState<Settings>({ statsEnabled: true, logsEnabled: true, maxLogEntries: 100, globalStrictMode: false, strictModeUntil: null });
  const [loading, setLoading] = useState(true);
  const [editingSite, setEditingSite] = useState<BlockedSite | null>(null);
  const [editingSchedule, setEditingSchedule] = useState<Schedule | null>(null);

  // Form state
  const [formName, setFormName] = useState("");
  const [formRules, setFormRules] = useState<PatternRule[]>([
    { pattern: "", allow: false },
  ]);
  const [formMethod, setFormMethod] = useState<UnlockMethod>("timer");
  const [formDuration, setFormDuration] = useState("10");
  const [formAutoRelock, setFormAutoRelock] = useState(
    String(DEFAULT_AUTO_RELOCK)
  );
  const [formScheduleId, setFormScheduleId] = useState<string | null>(null); // null = main list

  // Schedule form state
  const [scheduleFormName, setScheduleFormName] = useState("");
  const [scheduleFormDays, setScheduleFormDays] = useState<number[]>([1, 2, 3, 4, 5]); // Mon-Fri default
  const [scheduleFormStartTime, setScheduleFormStartTime] = useState("09:00");
  const [scheduleFormEndTime, setScheduleFormEndTime] = useState("18:00");
  const [scheduleFormStrictMode, setScheduleFormStrictMode] = useState(false);

  const loadData = useCallback(async () => {
    const [loadedSites, loadedStats, loadedSettings, loadedLogs, loadedSchedules] = await Promise.all([
      getBlockedSites(),
      getStats(),
      getSettings(),
      getUnlockLogs(),
      getSchedules(),
    ]);
    setSites(loadedSites);
    setStats(loadedStats);
    setSettings(loadedSettings);
    setLogs(loadedLogs);
    setSchedules(loadedSchedules);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const resetForm = useCallback(() => {
    setFormName("");
    setFormRules([{ pattern: "", allow: false }]);
    setFormMethod("timer");
    setFormDuration("10");
    setFormAutoRelock(String(DEFAULT_AUTO_RELOCK));
    setFormScheduleId(null);
    setEditingSite(null);
  }, []);

  const handleAddCurrentSite = useCallback(async () => {
    try {
      const result = await browser.runtime.sendMessage({
        type: "GET_CURRENT_TAB_URL",
      });
      if (result.domain) {
        // Update the first rule or add domain to existing rules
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
      unlockDuration: parseInt(formDuration) || 10,
      autoRelockAfter: formAutoRelock ? parseInt(formAutoRelock) : null,
      enabled: true,
      scheduleId: formScheduleId,
      pauseUntil: null,
    };

    if (editingSite) {
      await updateBlockedSite(editingSite.id, siteData);
    } else {
      await addBlockedSite(siteData);
    }

    resetForm();
    setView("main");
    loadData();
  }, [
    formName,
    formRules,
    formMethod,
    formDuration,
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
    setFormDuration(String(site.unlockDuration));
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
      await deleteBlockedSite(id);
      loadData();
    },
    [loadData]
  );

  const handleToggleStats = useCallback(async () => {
    const newSettings = { ...settings, statsEnabled: !settings.statsEnabled };
    await saveSettings(newSettings);
    setSettings(newSettings);
  }, [settings]);

  const handleClearStats = useCallback(async () => {
    await clearStats();
    loadData();
  }, [loadData]);

  const handlePauseSite = useCallback(async (id: string, minutes: number) => {
    await pauseSite(id, minutes);
    loadData();
  }, [loadData]);

  const handleResumeSite = useCallback(async (id: string) => {
    await resumeSite(id);
    loadData();
  }, [loadData]);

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
  }, [resetForm]);

  const resetScheduleForm = useCallback(() => {
    setScheduleFormName("");
    setScheduleFormDays([1, 2, 3, 4, 5]);
    setScheduleFormStartTime("09:00");
    setScheduleFormEndTime("18:00");
    setScheduleFormStrictMode(false);
    setEditingSchedule(null);
  }, []);

  const handleSaveSchedule = useCallback(async () => {
    if (!scheduleFormName.trim()) return;

    const scheduleData = {
      name: scheduleFormName.trim(),
      enabled: true,
      days: scheduleFormDays,
      startTime: scheduleFormStartTime,
      endTime: scheduleFormEndTime,
      strictMode: scheduleFormStrictMode,
    };

    if (editingSchedule) {
      await updateSchedule(editingSchedule.id, scheduleData);
    } else {
      await addSchedule(scheduleData);
    }

    resetScheduleForm();
    setView("schedules");
    loadData();
  }, [scheduleFormName, scheduleFormDays, scheduleFormStartTime, scheduleFormEndTime, scheduleFormStrictMode, editingSchedule, loadData]);

  const handleEditSchedule = useCallback((schedule: Schedule) => {
    setEditingSchedule(schedule);
    setScheduleFormName(schedule.name);
    setScheduleFormDays(schedule.days);
    setScheduleFormStartTime(schedule.startTime);
    setScheduleFormEndTime(schedule.endTime);
    setScheduleFormStrictMode(schedule.strictMode);
    setView("editSchedule");
  }, []);

  const handleToggleSchedule = useCallback(async (id: string, enabled: boolean) => {
    await updateSchedule(id, { enabled });
    loadData();
  }, [loadData]);

  const handleDeleteSchedule = useCallback(async (id: string) => {
    await deleteSchedule(id);
    loadData();
  }, [loadData]);

  const handleClearLogs = useCallback(async () => {
    await clearUnlockLogs();
    loadData();
  }, [loadData]);

  const toggleScheduleDay = useCallback((day: number) => {
    setScheduleFormDays((days) =>
      days.includes(day) ? days.filter((d) => d !== day) : [...days, day].sort()
    );
  }, []);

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

  return (
    <div className="w-[400px] h-[520px] bg-background text-foreground flex flex-col overflow-hidden dark">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-border/30 bg-muted/30">
        <div className="flex items-center gap-2">
          {view !== "main" && (
            <Button variant="ghost" size="icon-sm" onClick={handleBackToMain}>
              <IconArrowLeft className="size-4" />
            </Button>
          )}
          <IconShieldLock className="size-5 text-primary" />
          <h1 className="text-lg font-bold tracking-tight">
            {view === "main" && "distacted"}
            {view === "add" && "Block Site"}
            {view === "edit" && "Edit Block"}
            {view === "stats" && "Statistics"}
            {view === "settings" && "Settings"}
            {view === "logs" && "Unlock History"}
            {view === "schedules" && "Focus Schedules"}
            {(view === "addSchedule" || view === "editSchedule") && (editingSchedule ? "Edit Schedule" : "Add Schedule")}
          </h1>
        </div>
        {view === "main" && (
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setView("logs")}
              title="Unlock History"
            >
              <IconHistory className="size-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setView("schedules")}
              title="Focus Schedules"
            >
              <IconCalendarEvent className="size-4" />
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

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4 scrollbar-thin">
        {view === "main" && (
          <div className="space-y-3">
            {/* Global Strict Mode Toggle */}
            {sites.filter(s => !s.scheduleId).length > 0 && (
              <div className={`p-3 rounded-lg flex items-center justify-between ${settings.globalStrictMode ? "bg-destructive/10 border border-destructive/30" : "bg-muted/30"
                }`}>
                <div>
                  <div className="font-medium text-sm flex items-center gap-2">
                    🔒 Global Strict Mode
                    {settings.globalStrictMode && settings.strictModeUntil && (
                      <Badge variant="outline" className="text-xs">
                        {Math.ceil((settings.strictModeUntil - Date.now()) / 60000)}m left
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Disable unlock for all main list sites
                  </p>
                </div>
                {settings.globalStrictMode ? (
                  <Button size="sm" variant="outline" onClick={() => setGlobalStrictMode(false).then(loadData)}>
                    Disable
                  </Button>
                ) : (
                  <div className="relative group/strict">
                    <Button size="sm" variant="destructive">Enable</Button>
                    <div className="absolute right-0 top-full pt-1 hidden group-hover/strict:block">
                      <div className="bg-popover border rounded-md shadow-lg z-10">
                        <button onClick={() => setGlobalStrictMode(true, 30).then(loadData)} className="block w-full px-3 py-1.5 text-xs hover:bg-muted text-left whitespace-nowrap rounded-t-md">30 min</button>
                        <button onClick={() => setGlobalStrictMode(true, 60).then(loadData)} className="block w-full px-3 py-1.5 text-xs hover:bg-muted text-left whitespace-nowrap">1 hour</button>
                        <button onClick={() => setGlobalStrictMode(true, 120).then(loadData)} className="block w-full px-3 py-1.5 text-xs hover:bg-muted text-left whitespace-nowrap">2 hours</button>
                        <div className="px-2 py-1.5 border-t flex items-center gap-1">
                          <input
                            type="number"
                            min="1"
                            placeholder="min"
                            className="w-12 h-6 text-xs px-1 rounded border bg-background"
                            onClick={(e) => e.stopPropagation()}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                const val = parseInt((e.target as HTMLInputElement).value);
                                if (val > 0) setGlobalStrictMode(true, val).then(loadData);
                              }
                            }}
                          />
                          <span className="text-xs text-muted-foreground">custom</span>
                        </div>
                        <button onClick={() => setGlobalStrictMode(true).then(loadData)} className="block w-full px-3 py-1.5 text-xs hover:bg-muted text-left whitespace-nowrap border-t rounded-b-md">Permanent</button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {sites.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                <IconShieldLock className="size-12 mx-auto mb-3 opacity-30" />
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
              <p className="text-xs text-muted-foreground">
                <IconX className="size-3 inline text-destructive" /> = Block,{" "}
                <IconCheck className="size-3 inline text-green-500" /> = Allow
                (whitelist). Use *.domain.com for subdomains, domain.com/path
                for specific paths.
              </p>
            </div>

            <div className="space-y-2">
              <Label>Unlock Method</Label>
              <div className="grid gap-2">
                {(Object.keys(UNLOCK_METHOD_INFO) as UnlockMethod[]).map(
                  (method) => {
                    const info = UNLOCK_METHOD_INFO[method];
                    return (
                      <button
                        key={method}
                        type="button"
                        onClick={() => setFormMethod(method)}
                        className={`flex items-center gap-3 p-3 rounded-lg text-left transition-all ${formMethod === method
                          ? "bg-primary/15"
                          : "bg-muted/30 hover:bg-muted/50"
                          }`}
                      >
                        <div
                          className={`p-2 rounded-md ${formMethod === method
                            ? "bg-primary text-primary-foreground"
                            : "bg-muted/50 text-muted-foreground"
                            }`}
                        >
                          {info.icon}
                        </div>
                        <div>
                          <div className="font-medium text-sm">
                            {info.label}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {info.description}
                          </div>
                        </div>
                      </button>
                    );
                  }
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="duration">
                  {formMethod === "type" ? "Text Length" : "Duration (sec)"}
                </Label>
                <Input
                  id="duration"
                  type="number"
                  min="1"
                  value={formDuration}
                  onChange={(e) => setFormDuration(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="relock">Auto-relock (min)</Label>
                <Input
                  id="relock"
                  type="number"
                  min="1"
                  placeholder="Never"
                  value={formAutoRelock}
                  onChange={(e) => setFormAutoRelock(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Bind to Schedule</Label>
              <select
                value={formScheduleId || ""}
                onChange={(e) => setFormScheduleId(e.target.value || null)}
                className="w-full h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="">Main List (Always Blocked)</option>
                {schedules.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
              <p className="text-xs text-muted-foreground">
                Main list sites are always blocked. Scheduled sites only block during schedule.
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
                  distacted helps you stay focused by blocking distracting
                  websites. All data is stored locally and never leaves your
                  device.
                </p>
              </CardContent>
            </Card>
          </div>
        )}

        {view === "logs" && (
          <div className="space-y-3">
            {logs.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                <IconHistory className="size-12 mx-auto mb-3 opacity-30" />
                <p className="text-sm">No unlock history yet</p>
                <p className="text-xs mt-1">Unlock entries will appear here</p>
              </div>
            ) : (
              <>
                {logs.map((log) => (
                  <div key={log.id} className="p-3 rounded-lg bg-muted/30">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-sm font-medium">{log.siteName}</span>
                      <Badge variant="secondary" className="text-xs">
                        {log.unlockMethod}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground truncate">{log.url}</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {new Date(log.timestamp).toLocaleString()}
                    </p>
                  </div>
                ))}
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={handleClearLogs}
                  className="w-full mt-4"
                >
                  <IconTrash className="size-4" />
                  Clear History
                </Button>
              </>
            )}
          </div>
        )}

        {view === "schedules" && (
          <div className="space-y-3">
            {schedules.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                <IconCalendarEvent className="size-12 mx-auto mb-3 opacity-30" />
                <p className="text-sm">No schedules yet</p>
                <p className="text-xs mt-1">Create focus time periods</p>
              </div>
            ) : (
              schedules.map((schedule) => (
                <div
                  key={schedule.id}
                  className={`group p-3 rounded-lg transition-all ${schedule.enabled ? "bg-muted/40" : "bg-muted/20 opacity-60"
                    }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-sm">{schedule.name}</span>
                      {schedule.strictMode && (
                        <Badge variant="destructive" className="text-xs">Strict</Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <Button variant="ghost" size="icon-sm" onClick={() => handleEditSchedule(schedule)}>
                        <IconEdit className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => handleToggleSchedule(schedule.id, !schedule.enabled)}
                      >
                        {schedule.enabled ? <IconPlayerPause className="size-4" /> : <IconPlayerPlay className="size-4" />}
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => handleDeleteSchedule(schedule.id)}
                        className="text-destructive hover:text-destructive"
                      >
                        <IconTrash className="size-4" />
                      </Button>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {schedule.startTime} - {schedule.endTime}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {schedule.days.map((d) => ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d]).join(", ")}
                  </p>
                </div>
              ))
            )}
            <Button onClick={() => setView("addSchedule")} className="w-full mt-4">
              <IconPlus className="size-4" />
              Add Schedule
            </Button>
          </div>
        )}

        {(view === "addSchedule" || view === "editSchedule") && (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="scheduleName">Name</Label>
              <Input
                id="scheduleName"
                placeholder="Work Hours, Study Time, etc."
                value={scheduleFormName}
                onChange={(e) => setScheduleFormName(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label>Days</Label>
              <div className="flex gap-1">
                {["S", "M", "T", "W", "T", "F", "S"].map((day, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => toggleScheduleDay(i)}
                    className={`w-8 h-8 rounded-full text-xs font-medium transition-all ${scheduleFormDays.includes(i)
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted/30 text-muted-foreground hover:bg-muted/50"
                      }`}
                  >
                    {day}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="startTime">Start Time</Label>
                <Input
                  id="startTime"
                  type="time"
                  value={scheduleFormStartTime}
                  onChange={(e) => setScheduleFormStartTime(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="endTime">End Time</Label>
                <Input
                  id="endTime"
                  type="time"
                  value={scheduleFormEndTime}
                  onChange={(e) => setScheduleFormEndTime(e.target.value)}
                />
              </div>
            </div>

            <div className="flex items-center justify-between p-3 rounded-lg bg-muted/30">
              <div>
                <div className="font-medium text-sm">Strict Mode</div>
                <div className="text-xs text-muted-foreground">
                  Disable unlock challenges entirely
                </div>
              </div>
              <Button
                variant={scheduleFormStrictMode ? "destructive" : "outline"}
                size="sm"
                onClick={() => setScheduleFormStrictMode(!scheduleFormStrictMode)}
              >
                {scheduleFormStrictMode ? "Enabled" : "Disabled"}
              </Button>
            </div>

            <Button
              onClick={handleSaveSchedule}
              disabled={!scheduleFormName.trim()}
              className="w-full"
            >
              {editingSchedule ? (
                <>
                  <IconCheck className="size-4" />
                  Save Changes
                </>
              ) : (
                <>
                  <IconPlus className="size-4" />
                  Add Schedule
                </>
              )}
            </Button>
          </div>
        )}
      </div>

      {/* Footer - only on main view */}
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
