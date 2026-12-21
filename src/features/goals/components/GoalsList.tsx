import { router } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { Pressable, Text, View } from 'react-native';

import { GoalCard } from '@/features/goals/components/GoalCard';
import { inOrder, statusOf } from '@/features/goals/domain';
import { useGoals } from '@/features/goals/store';
import { useTasks } from '@/features/tasks/store';
import { ICON_STROKE, Row } from '@/shared/components/ui';
import { useData } from '@/shared/store/data';
import { useTheme } from '@/shared/theme';

export const newGoal = (identityId?: string) => router.push({ pathname: '/goal-form', params: identityId ? { identityId } : {} });

/** Every goal, soonest date first: the Goals view in Areas. */
export function GoalsList() {
  const p = useTheme();
  const today = useData((s) => s.day);
  const goals = useGoals();
  const tasks = useTasks();
  const open = goals.filter((g) => g.doneAt === null);
  const onPace = open.filter((g) => ['onPace', 'ahead'].includes(statusOf(g, today))).length;
  const summary = goals.length === 0 ? 'An outcome by a date, measured your way.' : `${open.length} open${open.length ? ` · ${onPace} on pace` : ''}`;
  return (
    <View className="gap-3">
      <Row className="justify-between gap-3">
        <Text className="flex-1 font-body text-body-sm text-muted">{summary}</Text>
        <Pressable onPress={() => newGoal()} accessibilityRole="button" className="h-9 flex-row items-center gap-1.5 rounded-pill bg-accent px-3.5 active:bg-accent-pressed">
          <Plus size={15} color={p.onAccent} strokeWidth={ICON_STROKE} />
          <Text className="font-body-bold text-[13px] leading-4 text-on-accent">New goal</Text>
        </Pressable>
      </Row>
      {inOrder(goals).map((g) => (
        <GoalCard key={g.id} goal={g} tasks={tasks} />
      ))}
      {goals.some((g) => g.due && g.doneAt === null) ? <Text className="font-body text-caption text-muted">The thin mark on each bar is where you’d be if you went at an even pace.</Text> : null}
    </View>
  );
}
