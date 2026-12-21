import { Check, Link as LinkIcon } from 'lucide-react-native';
import { Pressable, Text, View } from 'react-native';

import { formatTime } from '@/features/planning/domain';
import { useProjects } from '@/features/projects/store';
import { openTask, toggleTask } from '@/features/tasks/actions';
import { formatMins } from '@/features/tasks/domain';
import type { Task } from '@/features/tasks/model';
import { ICON_STROKE, Row } from '@/shared/components/ui';
import { cx } from '@/shared/lib/cx';
import { useData } from '@/shared/store/data';
import { accentFor, useTheme } from '@/shared/theme';

/** What sits under a task's title: when, and who it's for. */
export function taskSub(task: Task, names: string[], project?: string): string {
  return [task.day ? (task.time ? formatTime(task.time) : 'Anytime') : 'Someday', project, names.join(' · ')].filter(Boolean).join(' · ');
}

/** One task: the circle finishes it, the row opens it, and its estimate sits at the end. */
export function TaskRow({ task, canToggle = true }: { task: Task; canToggle?: boolean }) {
  const p = useTheme();
  const identities = useData((s) => s.identities);
  const who = task.identityIds.map((id) => identities.find((i) => i.id === id)).filter((i) => i !== undefined);
  // A task for no identity takes the neutral ink color, so it never borrows one's.
  const color = who[0] ? accentFor(p, who[0].accent).base : p.neutral[600];
  const project = useProjects().find((x) => x.id === task.projectId);
  const done = task.status === 'done';
  return (
    <Row className="gap-3 rounded-md bg-card px-4 py-3">
      <Pressable
        onPress={() => toggleTask(task)}
        disabled={!canToggle}
        hitSlop={8}
        accessibilityRole="checkbox"
        accessibilityLabel={task.title}
        accessibilityState={{ checked: done, disabled: !canToggle }}
        className="h-7 w-7 items-center justify-center rounded-full border-2"
        style={{ borderColor: color, backgroundColor: done ? color : 'transparent' }}>
        {done ? <Check size={16} color={p.onAccent} strokeWidth={ICON_STROKE} /> : null}
      </Pressable>
      <Pressable onPress={() => openTask(task)} accessibilityRole="button" accessibilityHint="Edit this task" className="flex-1 flex-row items-center gap-2">
        <View className="flex-1 gap-0.5">
          <Text className={cx('font-body-bold text-[15px]', done ? 'text-muted line-through' : 'text-ink')}>{task.title}</Text>
          <Text numberOfLines={1} className="font-body text-caption text-muted">
            {taskSub(task, who.map((i) => i.name), project?.name)}
          </Text>
        </View>
        {task.link ? <LinkIcon size={16} color={p.accentText} strokeWidth={ICON_STROKE} /> : null}
        {task.mins !== null ? (
          <View className="rounded-pill bg-chip px-2 py-[3px]">
            <Text className="font-body-semibold text-caption text-muted">{formatMins(task.mins)}</Text>
          </View>
        ) : null}
      </Pressable>
    </Row>
  );
}
