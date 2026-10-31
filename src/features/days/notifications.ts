// The tough-week nudge: an opt-in evening notification when the week is behind, with the honest
// math of how it can still end. Rescheduled whenever the week changes, so it never goes stale.
import * as Notifications from 'expo-notifications';

import { finishStrongText, resolveDays, weekOutlook, weekRecord } from '@/features/days/domain';
import { addDays, parseDay, weekStart } from '@/shared/lib/dates';
import { pointsOf, useData } from '@/shared/store/data';

const NUDGE_ID = 'tough-week';
const NUDGE_HOUR = 19;

let queue: Promise<void> = Promise.resolve();

/** Schedule tonight's nudge (or tomorrow's, once tonight's time has passed) when the week is tough; otherwise clear it. */
export function syncToughWeekNudge(): Promise<void> {
  queue = queue.then(async () => {
    await Notifications.cancelScheduledNotificationAsync(NUDGE_ID).catch(() => {});
    const s = useData.getState();
    if (!s.ready || !s.settings.toughWeekNudges) return;
    if (!(await Notifications.getPermissionsAsync()).granted) return;
    const days = resolveDays(s.days, s.dayGoals, s.metrics, (id) => pointsOf(s, id), s.day);
    const ws = weekStart(s.day);
    const outlook = weekOutlook(weekRecord(days, ws, s.day), s.day);
    if (!outlook.tough || outlook.daysLeft === 0) return;

    const at = parseDay(s.day);
    at.setHours(NUDGE_HOUR, 0, 0, 0);
    if (at.getTime() <= Date.now()) {
      // Tonight's has passed: tomorrow evening, if tomorrow is still this week.
      const tomorrow = addDays(s.day, 1);
      if (weekStart(tomorrow) !== ws) return;
      at.setDate(at.getDate() + 1);
    }
    await Notifications.scheduleNotificationAsync({
      identifier: NUDGE_ID,
      content: { title: 'Finish the week strong', body: finishStrongText(outlook), data: { url: '/' } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
    });
  });
  return queue.catch(() => {});
}

/** Keep the nudge in step with the week: days, goals, entries and the setting. */
export function startToughWeekSync() {
  syncToughWeekNudge();
  return useData.subscribe((s, prev) => {
    if (s.days !== prev.days || s.dayGoals !== prev.dayGoals || s.points !== prev.points || s.settings !== prev.settings || s.day !== prev.day) {
      syncToughWeekNudge();
    }
  });
}
