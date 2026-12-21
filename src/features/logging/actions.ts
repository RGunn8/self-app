// Logging from anywhere: a tracker entry, or a win for an identity. Both count as votes, and a log
// that's a milestone gets its moment instead of a toast.
import * as Haptics from 'expo-haptics';

import { entriesRepo } from '@/features/logging/repo';
import type { Metric } from '@/features/metrics/model';
import { plansRepo } from '@/features/planning/repo';
import { celebrate } from '@/features/progress/components/MomentCard';
import { afterLog } from '@/features/progress/views';
import { toast } from '@/shared/components/toast';
import { dayKey, today } from '@/shared/lib/dates';
import { useData } from '@/shared/store/data';

/** Log `value` to a tracker. Returns false if the write failed, so a form can keep what was typed. */
export function logEntry(metric: Pick<Metric, 'id' | 'name'>, value: number, when: Date = new Date()): boolean {
  const before = useData.getState();
  let id: string;
  try {
    id = entriesRepo.add(metric.id, value, when.getTime());
  } catch {
    return false;
  }
  const { moment, line } = afterLog(before, { kind: 'entry', metricId: metric.id, value, day: dayKey(when) }, `Logged ${metric.name}`);
  if (moment) celebrate(moment);
  else {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    toast(line, { label: 'Undo', onPress: () => entriesRepo.remove(id) });
  }
  return true;
}

/** A win that isn't a tracker ("Took Leo to the library"): a done intention for that identity today. */
export function logWin(identityId: string, title: string) {
  const id = plansRepo.addIntention({ day: today(), time: null, identityId, title, metricId: null, amount: null });
  plansRepo.setStatus(id, 'done');
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  toast(`Win logged: ${title.trim()}`, { label: 'Undo', onPress: () => plansRepo.remove(id) });
}
