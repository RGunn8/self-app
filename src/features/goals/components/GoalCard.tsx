import { router } from 'expo-router';
import { Target } from 'lucide-react-native';
import { Text, View } from 'react-native';

import { evenPace, type GoalStatus, measureLabel, nextUp, progress, progressLabel, STATUS_LABEL, statusOf } from '@/features/goals/domain';
import type { Goal } from '@/features/goals/model';
import type { Task } from '@/features/tasks/model';
import { PaceBar } from '@/shared/components/charts';
import { Card, Overline, Row } from '@/shared/components/ui';
import { fmt } from '@/shared/lib/dates';
import { useData } from '@/shared/store/data';
import { accentFor, type Palette, useTheme } from '@/shared/theme';

/** The colors a goal takes: its identity's, or neutral ones when it serves none. */
export function useGoalAccent(goal: Goal) {
  const p = useTheme();
  const identity = useData((s) => s.identities.find((i) => i.id === goal.identityId));
  const acc = identity ? accentFor(p, identity.accent) : { base: p.neutral[600], tint: p.chip, deep: p.textMuted };
  return { identity, acc };
}

/** How a status is colored: only "reached" and "ahead" get the positive color; nothing is ever a warning red. */
export function statusColors(p: Palette, status: GoalStatus): { bg: string; fg: string } {
  if (status === 'reached' || status === 'ahead') return { bg: p.chip, fg: p.positive };
  if (status === 'catchingUp' || status === 'pastDate') return { bg: p.accents.runner.tint, fg: p.accents.runner.deep };
  return { bg: p.chip, fg: p.textMuted };
}

/** A goal at a glance: what it's measured by, how far along against an even pace, and what's next. */
export function GoalCard({ goal, tasks }: { goal: Goal; tasks: Task[] }) {
  const p = useTheme();
  const today = useData((s) => s.day);
  const { identity, acc } = useGoalAccent(goal);
  const status = statusOf(goal, today);
  const sc = statusColors(p, status);
  const ratio = progress(goal);
  const next = nextUp(goal, tasks);
  const reached = goal.milestones.filter((m) => m.doneAt !== null).length;
  return (
    <Card onPress={() => router.push({ pathname: '/goal/[id]', params: { id: goal.id } })} className={goal.doneAt !== null ? 'gap-2.5 opacity-60' : 'gap-2.5'}>
      <Row className="items-start gap-2.5">
        <View className="h-9 w-9 items-center justify-center rounded-full" style={{ backgroundColor: acc.tint }}>
          <Target size={17} color={acc.deep} strokeWidth={2.25} />
        </View>
        <View className="flex-1 gap-0.5">
          <Text className="font-heading text-heading-card text-ink">{goal.title}</Text>
          <Text numberOfLines={1} className="font-body text-caption text-muted">
            {[measureLabel(goal), identity?.name, goal.due ? `by ${fmt.short(goal.due)}` : null].filter(Boolean).join(' · ')}
          </Text>
        </View>
        <View className="rounded-pill px-2.5 py-1" style={{ backgroundColor: sc.bg }}>
          <Text className="font-body-bold text-[12px] leading-4" style={{ color: sc.fg }}>
            {STATUS_LABEL[status]}
          </Text>
        </View>
      </Row>
      <PaceBar ratio={ratio} pace={goal.doneAt === null ? evenPace(goal, today) : null} color={acc.base} track={acc.tint} mark={p.text} label={`${Math.round(ratio * 100)}% of the way`} />
      <Row className="justify-between">
        <Text className="font-body-semibold text-label text-ink">{progressLabel(goal)}</Text>
        <Text className="font-body-semibold text-label text-muted">{Math.round(ratio * 100)}%</Text>
      </Row>
      {next && goal.doneAt === null ? (
        <Row className="gap-2 border-t border-divider pt-2.5">
          <Overline color={p.accentText}>Next</Overline>
          <Text numberOfLines={1} className="flex-1 font-body text-body-sm text-ink">
            {next}
          </Text>
          {goal.measure === 'number' && goal.milestones.length ? (
            <Text className="font-body text-caption text-muted">
              {reached} of {goal.milestones.length}
            </Text>
          ) : null}
        </Row>
      ) : null}
    </Card>
  );
}
