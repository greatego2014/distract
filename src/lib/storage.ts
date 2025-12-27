// Types for the extension

export type UnlockMethod = "timer" | "hold" | "type";

export interface PatternRule {
  pattern: string; // URL pattern (e.g., "twitter.com", "*.reddit.com", "x.com/messages")
  allow: boolean; // true = allow (whitelist), false = block
}

export interface BlockedSite {
  id: string;
  name: string; // Display name for the rule set
  rules: PatternRule[]; // Multiple patterns with allow/deny
  unlockMethod: UnlockMethod;
  unlockDuration: number; // seconds for timer/hold, or length of text to type
  autoRelockAfter: number | null; // minutes before re-locking, null = no auto-relock
  enabled: boolean;
  createdAt: number;
  scheduleId: string | null; // null = main list (always blocked), otherwise bound to schedule
  pauseUntil: number | null; // timestamp when pause expires, null = not paused
}

export interface SiteStats {
  siteId: string;
  visitCount: number;
  passedCount: number;
  timeSpentMs: number; // time spent on site after unlocking
  lastVisit: number;
}

// Unlock Log Entry
export interface UnlockLogEntry {
  id: string;
  siteId: string;
  siteName: string;
  url: string;
  unlockMethod: UnlockMethod;
  timestamp: number;
}

// Schedule (Focus Time)
export interface Schedule {
  id: string;
  name: string;           // e.g., "Work Hours"
  enabled: boolean;
  days: number[];         // 0-6 (Sun-Sat)
  startTime: string;      // "09:00" (HH:mm)
  endTime: string;        // "18:00" (HH:mm)
  strictMode: boolean;    // If true, disable unlock challenges during schedule
}

export interface Settings {
  statsEnabled: boolean;
  logsEnabled: boolean;
  maxLogEntries: number;
  globalStrictMode: boolean; // strict mode for main list sites
  strictModeUntil: number | null; // timestamp when strict mode expires, null = permanent
}

// Default values
export const defaultSettings: Settings = {
  statsEnabled: true,
  logsEnabled: true,
  maxLogEntries: 100,
  globalStrictMode: false,
  strictModeUntil: null,
};

export const DEFAULT_AUTO_RELOCK = 3; // 3 minutes default

// Storage keys
const STORAGE_KEYS = {
  BLOCKED_SITES: "blockedSites",
  STATS: "siteStats",
  SETTINGS: "settings",
  UNLOCK_LOGS: "unlockLogs",
  SCHEDULES: "schedules",
} as const;

// Generate a short random ID
export function generateId(): string {
  return Math.random().toString(36).substring(2, 10);
}

// Generate annoying text to type
export function generateAnnoyingText(): string {
  return crypto.randomUUID();
}

// Storage helpers
export async function getBlockedSites(): Promise<BlockedSite[]> {
  const result = (await browser.storage.local.get(
    STORAGE_KEYS.BLOCKED_SITES
  )) as Record<string, BlockedSite[] | undefined>;
  return result[STORAGE_KEYS.BLOCKED_SITES] ?? [];
}

export async function saveBlockedSites(sites: BlockedSite[]): Promise<void> {
  await browser.storage.local.set({ [STORAGE_KEYS.BLOCKED_SITES]: sites });
}

export async function addBlockedSite(
  site: Omit<BlockedSite, "id" | "createdAt">
): Promise<BlockedSite> {
  const sites = await getBlockedSites();
  const newSite: BlockedSite = {
    ...site,
    id: generateId(),
    createdAt: Date.now(),
  };
  sites.push(newSite);
  await saveBlockedSites(sites);
  return newSite;
}

export async function updateBlockedSite(
  id: string,
  updates: Partial<BlockedSite>
): Promise<void> {
  const sites = await getBlockedSites();
  const index = sites.findIndex((s) => s.id === id);
  if (index !== -1) {
    sites[index] = { ...sites[index], ...updates };
    await saveBlockedSites(sites);
  }
}

export async function deleteBlockedSite(id: string): Promise<void> {
  const sites = await getBlockedSites();
  await saveBlockedSites(sites.filter((s) => s.id !== id));
}

// Stats helpers
export async function getStats(): Promise<SiteStats[]> {
  const result = (await browser.storage.local.get(
    STORAGE_KEYS.STATS
  )) as Record<string, SiteStats[] | undefined>;
  return result[STORAGE_KEYS.STATS] ?? [];
}

export async function updateStats(
  siteId: string,
  update: Partial<SiteStats> & {
    incrementVisit?: boolean;
    incrementPassed?: boolean;
    addTime?: number;
  }
): Promise<void> {
  const stats = await getStats();
  let siteStats = stats.find((s) => s.siteId === siteId);

  if (!siteStats) {
    siteStats = {
      siteId,
      visitCount: 0,
      passedCount: 0,
      timeSpentMs: 0,
      lastVisit: Date.now(),
    };
    stats.push(siteStats);
  }

  if (update.incrementVisit) siteStats.visitCount++;
  if (update.incrementPassed) siteStats.passedCount++;
  if (update.addTime) siteStats.timeSpentMs += update.addTime;
  siteStats.lastVisit = Date.now();

  await browser.storage.local.set({ [STORAGE_KEYS.STATS]: stats });
}

export async function clearStats(): Promise<void> {
  await browser.storage.local.set({ [STORAGE_KEYS.STATS]: [] });
}

// Settings helpers
export async function getSettings(): Promise<Settings> {
  const result = (await browser.storage.local.get(
    STORAGE_KEYS.SETTINGS
  )) as Record<string, Settings | undefined>;
  return { ...defaultSettings, ...(result[STORAGE_KEYS.SETTINGS] ?? {}) };
}

export async function saveSettings(settings: Settings): Promise<void> {
  await browser.storage.local.set({ [STORAGE_KEYS.SETTINGS]: settings });
}

// URL matching helper - matches a single pattern against URL
export function urlMatchesPattern(url: string, pattern: string): boolean {
  try {
    const urlObj = new URL(url);
    const hostname = urlObj.hostname.toLowerCase();
    const pathname = urlObj.pathname.toLowerCase();

    // Normalize pattern: strip protocol if accidentally included
    const normalizedPattern = pattern
      .toLowerCase()
      .trim()
      .replace(/^https?:\/\//, "")
      .replace(/^www\./, "");

    // Handle path patterns (e.g., "x.com/messages")
    if (normalizedPattern.includes("/")) {
      const slashIndex = normalizedPattern.indexOf("/");
      const hostPattern = normalizedPattern.slice(0, slashIndex);
      const pathPattern = normalizedPattern.slice(slashIndex);
      const normalizedPath = pathname.toLowerCase();
      const normalizedPathPattern = pathPattern.toLowerCase();
      const normalizedHost = hostname.toLowerCase().replace(/^www\./, "");

      let hostMatches = false;

      if (hostPattern.startsWith("*.")) {
        const domain = hostPattern.slice(2);
        hostMatches =
          normalizedHost === domain || normalizedHost.endsWith("." + domain);
      } else if (hostPattern.includes("*")) {
        const regexPattern = hostPattern
          .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
          .replace(/\*/g, ".*");
        const regex = new RegExp(`^${regexPattern}$`, "i");
        hostMatches =
          regex.test(normalizedHost) || regex.test(hostname.toLowerCase());
      } else {
        hostMatches =
          normalizedHost === hostPattern ||
          hostname.toLowerCase() === hostPattern ||
          hostname.toLowerCase() === "www." + hostPattern;
      }

      if (!hostMatches) return false;

      if (normalizedPathPattern.includes("*")) {
        const regexPattern = normalizedPathPattern
          .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
          .replace(/\*/g, ".*");
        const regex = new RegExp(`^${regexPattern}$`, "i");
        return regex.test(normalizedPath);
      }

      const cleanPattern = normalizedPathPattern.replace(/\/$/, "");
      const cleanPath = normalizedPath.replace(/\/$/, "");
      return (
        cleanPath === cleanPattern || cleanPath.startsWith(cleanPattern + "/")
      );
    }

    const normalizedHost = hostname.toLowerCase().replace(/^www\./, "");

    // Handle wildcard patterns like "*.example.com"
    if (normalizedPattern.startsWith("*.")) {
      const domain = normalizedPattern.slice(2);
      return normalizedHost === domain || normalizedHost.endsWith("." + domain);
    }

    // Handle patterns with wildcards in the middle
    if (normalizedPattern.includes("*")) {
      const regexPattern = normalizedPattern
        .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
        .replace(/\*/g, ".*");
      const regex = new RegExp(`^${regexPattern}$`, "i");
      return regex.test(normalizedHost) || regex.test(hostname.toLowerCase());
    }

    // Handle exact domain matches (also match www. variants)
    return (
      normalizedHost === normalizedPattern ||
      hostname.toLowerCase() === normalizedPattern ||
      hostname.toLowerCase() === "www." + normalizedPattern
    );
  } catch {
    return false;
  }
}


// Check if URL matches a blocked site's rules
export function urlMatchesSiteRules(url: string, site: BlockedSite): boolean {
  if (!site.enabled) return false;

  let isBlocked = false;

  // Process rules in order - allow rules can override block rules
  for (const rule of site.rules) {
    if (urlMatchesPattern(url, rule.pattern)) {
      if (rule.allow) {
        // Allow rule matches - don't block this URL
        return false;
      } else {
        // Block rule matches
        isBlocked = true;
      }
    }
  }

  return isBlocked;
}

// Find matching blocked site for a URL
export async function findMatchingBlockedSite(
  url: string
): Promise<BlockedSite | null> {
  const sites = await getBlockedSites();
  return sites.find((site) => urlMatchesSiteRules(url, site)) || null;
}

// Format time duration
export function formatDuration(ms: number): string {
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
}

// Get current tab URL (for popup)
export async function getCurrentTabUrl(): Promise<string | null> {
  try {
    const [tab] = await browser.tabs.query({
      active: true,
      currentWindow: true,
    });
    return tab?.url || null;
  } catch {
    return null;
  }
}

// Extract domain from URL
export function extractDomain(url: string): string {
  try {
    const urlObj = new URL(url);
    return urlObj.hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

// ============ Unlock Logs ============

export async function getUnlockLogs(): Promise<UnlockLogEntry[]> {
  const result = (await browser.storage.local.get(
    STORAGE_KEYS.UNLOCK_LOGS
  )) as Record<string, UnlockLogEntry[] | undefined>;
  return result[STORAGE_KEYS.UNLOCK_LOGS] ?? [];
}

export async function addUnlockLog(
  entry: Omit<UnlockLogEntry, "id" | "timestamp">
): Promise<void> {
  const settings = await getSettings();
  if (!settings.logsEnabled) return;

  const logs = await getUnlockLogs();
  const newEntry: UnlockLogEntry = {
    ...entry,
    id: generateId(),
    timestamp: Date.now(),
  };

  // Add to beginning and trim to max entries
  logs.unshift(newEntry);
  const trimmedLogs = logs.slice(0, settings.maxLogEntries);

  await browser.storage.local.set({ [STORAGE_KEYS.UNLOCK_LOGS]: trimmedLogs });
}

export async function clearUnlockLogs(): Promise<void> {
  await browser.storage.local.set({ [STORAGE_KEYS.UNLOCK_LOGS]: [] });
}

// ============ Schedules ============

export async function getSchedules(): Promise<Schedule[]> {
  const result = (await browser.storage.local.get(
    STORAGE_KEYS.SCHEDULES
  )) as Record<string, Schedule[] | undefined>;
  return result[STORAGE_KEYS.SCHEDULES] ?? [];
}

export async function saveSchedules(schedules: Schedule[]): Promise<void> {
  await browser.storage.local.set({ [STORAGE_KEYS.SCHEDULES]: schedules });
}

export async function addSchedule(
  schedule: Omit<Schedule, "id">
): Promise<Schedule> {
  const schedules = await getSchedules();
  const newSchedule: Schedule = {
    ...schedule,
    id: generateId(),
  };
  schedules.push(newSchedule);
  await saveSchedules(schedules);
  return newSchedule;
}

export async function updateSchedule(
  id: string,
  updates: Partial<Schedule>
): Promise<void> {
  const schedules = await getSchedules();
  const index = schedules.findIndex((s) => s.id === id);
  if (index !== -1) {
    schedules[index] = { ...schedules[index], ...updates };
    await saveSchedules(schedules);
  }
}

export async function deleteSchedule(id: string): Promise<void> {
  const schedules = await getSchedules();
  await saveSchedules(schedules.filter((s) => s.id !== id));
}

// Check if a schedule is currently active
export function isScheduleActive(schedule: Schedule, now: Date = new Date()): boolean {
  if (!schedule.enabled) return false;

  const currentDay = now.getDay(); // 0-6
  if (!schedule.days.includes(currentDay)) return false;

  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const [startH, startM] = schedule.startTime.split(":").map(Number);
  const [endH, endM] = schedule.endTime.split(":").map(Number);
  const startMinutes = startH * 60 + startM;
  const endMinutes = endH * 60 + endM;

  return currentMinutes >= startMinutes && currentMinutes < endMinutes;
}

// Get the first active strict schedule (if any)
export async function getActiveStrictSchedule(): Promise<Schedule | null> {
  const schedules = await getSchedules();
  const now = new Date();
  return schedules.find((s) => s.strictMode && isScheduleActive(s, now)) || null;
}

// Check if a site is currently paused
export function isSitePaused(site: BlockedSite): boolean {
  return site.pauseUntil !== null && Date.now() < site.pauseUntil;
}

// Check if site should be blocked based on schedule binding
export async function shouldBlockSite(site: BlockedSite): Promise<boolean> {
  if (!site.enabled) return false;
  if (isSitePaused(site)) return false;

  // Main list (no schedule) = always blocked
  if (!site.scheduleId) return true;

  // Check if bound schedule is active
  const schedules = await getSchedules();
  const schedule = schedules.find((s) => s.id === site.scheduleId);
  if (!schedule || !schedule.enabled) return false;
  return isScheduleActive(schedule);
}

// Check if strict mode applies to a site
export async function shouldUseStrictMode(site: BlockedSite): Promise<{ strict: boolean; reason: string | null }> {
  const settings = await getSettings();

  // Main list site + global strict mode
  if (!site.scheduleId && settings.globalStrictMode) {
    // Check if strict mode timer expired
    if (!settings.strictModeUntil || Date.now() < settings.strictModeUntil) {
      return { strict: true, reason: "Global Strict Mode" };
    }
  }

  // Schedule-bound site with strict schedule
  if (site.scheduleId) {
    const schedules = await getSchedules();
    const schedule = schedules.find((s) => s.id === site.scheduleId);
    if (schedule?.strictMode && isScheduleActive(schedule)) {
      return { strict: true, reason: schedule.name };
    }
  }

  return { strict: false, reason: null };
}

// Pause a site for a duration (in minutes)
export async function pauseSite(id: string, durationMinutes: number): Promise<void> {
  const pauseUntil = Date.now() + durationMinutes * 60 * 1000;
  await updateBlockedSite(id, { pauseUntil });
}

// Resume a paused site
export async function resumeSite(id: string): Promise<void> {
  await updateBlockedSite(id, { pauseUntil: null });
}

// Toggle global strict mode with optional duration (in minutes)
export async function setGlobalStrictMode(enabled: boolean, durationMinutes?: number): Promise<void> {
  const settings = await getSettings();
  const strictModeUntil = enabled && durationMinutes ? Date.now() + durationMinutes * 60 * 1000 : null;
  await saveSettings({ ...settings, globalStrictMode: enabled, strictModeUntil });
}
