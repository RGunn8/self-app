import * as Haptics from 'expo-haptics';

import { celebrate } from '@/features/progress/components/MomentCard';
import { afterLog } from '@/features/progress/views';
import { setDayDraft } from '@/features/systems/dayDraft';
import type { CompletionLevel } from '@/features/systems/model';
import { systemsRepo } from '@/features/systems/repo';
import { toast } from '@/shared/components/toast';
import { useData } from '@/shared/store/data';

export function toggleSystemStep(systemId: string, day: string, checked: string[], stepId: string, done: boolean) {
  if (done) return;
  Haptics.selectionAsync();
  const next = checked.includes(stepId) ? checked.filter((x) => x !== stepId) : [...checked, stepId];
  setDayDraft(systemId, next, day);
}

export function completeSystemSession(
  systemId: string,
  day: string,
  how: CompletionLevel,
  checkedStepIds: string[],
  systemName: string,
  minimum: string,
) {
  const before = useData.getState();
  const stepIds = how === 'minimum' ? [] : checkedStepIds;
  const { completionId, logged } = systemsRepo.markDone(systemId, day, stepIds, how);
  setDayDraft(systemId, [], day);

  const line =
    how === 'minimum' ? `Minimum done. ${minimum} still counts.` : `${systemName} done for today`;
  const names = logged.map((m) => before.metrics.find((x) => x.id === m)?.name).filter(Boolean);
  const undo = { label: 'Undo', onPress: () => systemsRepo.undo(completionId) };
  const result = afterLog(before, { kind: 'system', systemId, day }, names.length ? `${line} Logged ${names.join(', ')}` : line);
  if (result.moment) {
    celebrate(result.moment, undo);
  } else {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    toast(result.line, undo);
  }
}