// The slow-stretch nudge: an opt-in evening notification after a couple of slow days, offering a
// small step. Rescheduled whenever the days change, so it never goes stale.
import * as Notifications from 'expo-notifications';

import { slowStretch } from '@/features/days/domain';
import { parseDay } from '@/shared/lib/dates';
import { useData } from '@/shared/store/data';

const NUDGE_ID = 'tough-week';
const NUDGE_HOUR = 19;

let queue: Promise<void> = Promise.resolve();

/** Schedule tonight's nudge after a slow stretch, unless tonight's time has passed or today is rated; otherwise clear it. */
export function syncToughWeekNudge(): Promise<void> {
  queue = queue.then(async () => {
    await Notifications.cancelScheduledNotificationAsync(NUDGE_ID).catch(() => {});
    const s = useData.getState();
    if (!s.ready || !s.settings.toughWeekNudges) return;
    if (!(await Notifications.getPermissionsAsync()).granted) return;
    if (!slowStretch(s.days, s.day)) return;
    // Today's own rating already answers it.
    if (s.days.some((d) => d.day === s.day && d.steps !== null)) return;
    const at = parseDay(s.day);
    at.setHours(NUDGE_HOUR, 0, 0, 0);
    if (at.getTime() <= Date.now()) return;
    await Notifications.scheduleNotificationAsync({
      identifier: NUDGE_ID,
      content: { title: 'A small step counts', body: 'Slow days happen. One small step today gets things moving again.', data: { url: '/' } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
    });
  });
  return queue.catch(() => {});
}

/** Keep the nudge in step with the days and the setting. */
export function startToughWeekSync() {
  syncToughWeekNudge();
  return useData.subscribe((s, prev) => {
    if (s.days !== prev.days || s.settings !== prev.settings || s.day !== prev.day) {
      syncToughWeekNudge();
    }
  });
}
