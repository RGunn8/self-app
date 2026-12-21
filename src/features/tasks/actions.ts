// Doing, moving and dropping tasks, each with an Undo.
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';

import type { Task } from '@/features/tasks/model';
import { tasksRepo } from '@/features/tasks/repo';
import { toast } from '@/shared/components/toast';
import { addDays, fmt, today } from '@/shared/lib/dates';

export const openTask = (task: Task) => router.push({ pathname: '/task/[id]', params: { id: task.id } });
export const newTask = (day?: string | null) => router.push({ pathname: '/task/[id]', params: { id: 'new', ...(day ? { day } : null) } });

export function toggleTask(task: Task) {
  if (task.status === 'done') return tasksRepo.setDone(task.id, false);
  tasksRepo.setDone(task.id, true);
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  toast(`Done: ${task.title}`, { label: 'Undo', onPress: () => tasksRepo.setDone(task.id, false) });
}

/** Move a task to a day (null for Someday), keeping the way back. */
export function moveTask(task: Task, day: string | null) {
  const { day: fromDay, time } = task;
  tasksRepo.setDay(task.id, day);
  const where = day === null ? 'Someday' : day === today() ? 'today' : day === addDays(today(), 1) ? 'tomorrow' : fmt.dowShort(day);
  toast(`Moved to ${where}: ${task.title}`, {
    label: 'Undo',
    onPress: () => tasksRepo.update(task.id, { ...task, day: fromDay, time }),
  });
}

export function removeTask(task: Task) {
  const gone = tasksRepo.remove(task.id);
  toast(`Removed: ${task.title}`, gone ? { label: 'Undo', onPress: () => tasksRepo.restore(gone) } : undefined);
}
