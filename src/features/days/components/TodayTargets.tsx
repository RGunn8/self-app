import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { Lock } from 'lucide-react-native';
import { useEffect, useRef } from 'react';
import { Pressable, Text } from 'react-native';

import { GoalList } from '@/features/days/components/GoalList';
import { phaseOf, trackersLocked } from '@/features/days/domain';
import { useDayRecord } from '@/features/days/views';
import { formatTime } from '@/features/planning/domain';
import { toast } from '@/shared/components/toast';
import { Card, ICON_STROKE, Overline, Row } from '@/shared/components/ui';
import { clockTime } from '@/shared/lib/dates';
import { useData } from '@/shared/store/data';
import { useTheme } from '@/shared/theme';

/** Today's tracker targets, logged as you go. Nothing when the day has none. */
export function TodayTargets() {
  const p = useTheme();
  const t = useData((s) => s.day);
  const record = useDayRecord(t);
  const lockTime = useData((s) => s.settings.planLockTime ?? null);
  const locked = trackersLocked(t, t, clockTime(), lockTime);
  const done = phaseOf(record, new Date().getHours()) === 'done';
  const goals = record?.goals ?? [];
  const met = goals.filter((g) => g.met).length;

  // Celebrate the moment every target is hit: only on the change, never on opening the app.
  const allMet = record?.allMet === true;
  const wasMet = useRef(allMet);
  useEffect(() => {
    if (allMet && !wasMet.current) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      toast('Every target hit. That’s a big step.');
    }
    wasMet.current = allMet;
  }, [allMet]);

  if (goals.length === 0) return null;
  return (
    <Card className="gap-3 p-[18px]">
      <Pressable
        onPress={() => router.push({ pathname: '/day/[day]/start', params: { day: t } })}
        accessibilityRole="button"
        accessibilityHint="Change today’s targets"
        className="gap-1">
        <Overline>Today’s targets</Overline>
        <Text className="font-heading text-heading-card text-ink">
          {met === goals.length ? 'Every target hit' : `${met} of ${goals.length} ${goals.length === 1 ? 'target' : 'targets'} hit`}
        </Text>
      </Pressable>
      <GoalList goals={goals} onLog={done ? undefined : (metricId) => router.push({ pathname: '/log', params: { metricId } })} />
      {locked && lockTime && !done ? (
        <Row className="gap-1.5">
          <Lock size={12} color={p.textMuted} strokeWidth={ICON_STROKE} />
          <Text className="font-body text-caption text-muted">Targets locked at {formatTime(lockTime)}</Text>
        </Row>
      ) : null}
    </Card>
  );
}
