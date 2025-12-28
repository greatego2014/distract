import { getSchedules, getBlockedSites, isSitePaused } from "./storage";

export const SCHEDULE_ALARM_PREFIX = "schedule_check_";

export async function calculateNextAlarmTime(): Promise<number | null> {
  const schedules = await getSchedules();
  const sites = await getBlockedSites();
  const now = new Date();
  const currentTimestamp = now.getTime();
  const currentDay = now.getDay();

  let nextEventTime: number | null = null;

  // 1. Check for Pause Expiry
  for (const site of sites) {
    if (site.pauseUntil && site.pauseUntil > currentTimestamp) {
      if (nextEventTime === null || site.pauseUntil < nextEventTime) {
        nextEventTime = site.pauseUntil;
      }
    }
  }

  // 2. Check for Schedule Start/End
  for (const schedule of schedules) {
    if (!schedule.enabled) continue;

    // Only consider today if schedule is active on this day
    // Actually, we should check next 24 hours to be safe, but today is most critical.
    // If today is not in days, we check if tomorrow is?
    // For simplicity, let's just check today's start/end times.
    // If we missed today's times, we look at tomorrow?
    // This can get complex.
    // Simplified approach: Calculate next start or end time that is in the future.

    const [startH, startM] = schedule.startTime.split(":").map(Number);
    const [endH, endM] = schedule.endTime.split(":").map(Number);

    const startTime = new Date(now);
    startTime.setHours(startH, startM, 0, 0);

    const endTime = new Date(now);
    endTime.setHours(endH, endM, 0, 0);

    // If active today
    if (schedule.days.includes(currentDay)) {
        if (startTime.getTime() > currentTimestamp) {
             if (nextEventTime === null || startTime.getTime() < nextEventTime) {
                nextEventTime = startTime.getTime();
            }
        }
        if (endTime.getTime() > currentTimestamp) {
             if (nextEventTime === null || endTime.getTime() < nextEventTime) {
                nextEventTime = endTime.getTime();
            }
        }
    }

    // Also check tomorrow (if strictly needed, but alarm usually runs daily? No.)
    // If we are past all events today, we should probably set an alarm for tomorrow's first event?
    // Or just run every hour?
    // Let's stick to "next event today" or "start of next day" (midnight).

    const midnight = new Date(now);
    midnight.setHours(24, 0, 0, 0); // Next midnight
    if (nextEventTime === null || midnight.getTime() < nextEventTime) {
        nextEventTime = midnight.getTime();
    }
  }

  return nextEventTime;
}
