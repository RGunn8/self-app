// Keeps the Today widget in step with the snapshot. Each push carries two timeline entries, today
// now and tomorrow from midnight, so the widget turns over on its own while the app isn't running.
import { Platform } from 'react-native';

import { dayDataOf } from '@/features/progress/views';
import { signedOutProps, todaySummary } from '@/features/widgets/summary';
import TodayWidget from '@/features/widgets/TodayWidget';
import { addDays, parseDay } from '@/shared/lib/dates';
import { type Snapshot, useData } from '@/shared/store/data';

const DEBOUNCE_MS = 500;

function push(s: Snapshot) {
  const data = dayDataOf(s);
  const tomorrow = addDays(s.day, 1);
  TodayWidget.updateTimeline([
    { date: new Date(), props: todaySummary(s.day, data, s.settings) },
    { date: parseDay(tomorrow), props: todaySummary(tomorrow, data, s.settings) },
  ]);
}

/** Push now, then again (debounced) whenever something the widget shows changes. Returns the unsubscribe. */
export function startWidgetSync(): () => void {
  if (Platform.OS !== 'ios') return () => {};
  let timer: ReturnType<typeof setTimeout> | null = null;
  push(useData.getState());
  const stop = useData.subscribe((s, prev) => {
    if (
      s.plans === prev.plans &&
      s.completions === prev.completions &&
      s.entries === prev.entries &&
      s.settings === prev.settings &&
      s.identities === prev.identities &&
      s.pauses === prev.pauses &&
      s.systems === prev.systems &&
      s.day === prev.day
    ) {
      return;
    }
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      const now = useData.getState();
      if (now.ready) push(now);
    }, DEBOUNCE_MS);
  });
  return () => {
    if (timer) clearTimeout(timer);
    stop();
  };
}

/** Show "Sign in" so the widget never keeps the last person's plans. */
export function clearWidget() {
  if (Platform.OS === 'ios') TodayWidget.updateSnapshot(signedOutProps);
}
