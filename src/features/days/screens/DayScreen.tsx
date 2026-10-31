import { router, useLocalSearchParams } from 'expo-router';
import { Check, ChevronLeft, ChevronRight, Lock, Minus } from 'lucide-react-native';
import { useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';

import { GoalList } from '@/features/days/components/GoalList';
import { statusOf, trackersLocked } from '@/features/days/domain';
import { useDayEvidence, useDayRecord } from '@/features/days/views';
import { dayPlan, formatTime } from '@/features/planning/domain';
import { usePlanData } from '@/features/planning/views';
import { Avatar, Button, Card, HeaderAction, ICON_STROKE, NavHeader, Overline, Pill, Row, Screen } from '@/shared/components/ui';
import { cx } from '@/shared/lib/cx';
import { addDays, clockTime, fmt } from '@/shared/lib/dates';
import { useData } from '@/shared/store/data';
import { accentFor, type Palette, useTheme } from '@/shared/theme';

const go = (pathname: '/day/[day]/start' | '/day/[day]/review', day: string) => router.push({ pathname, params: { day } });

function relative(day: string, t: string) {
  if (day === t) return 'Today';
  if (day === addDays(t, 1)) return 'Tomorrow';
  if (day === addDays(t, -1)) return 'Yesterday';
  return null;
}

function StatusPill({ p, status }: { p: Palette; status: ReturnType<typeof statusOf> }) {
  if (status === 'won') return <Pill label="Won" bg={p.accent} fg={p.onAccent} />;
  if (status === 'lost') return <Pill label="Not this time" bg={p.chip} fg={p.textMuted} />;
  if (status === 'open') return <Pill label="In play" bg={p.chip} fg={p.text} />;
  if (status === 'future') return <Pill label="Ahead" bg={p.chip} fg={p.textMuted} />;
  return null;
}

/** One day: the plan beforehand; the plan against what actually happened afterwards. */
export default function DayScreen() {
  const { day } = useLocalSearchParams<{ day: string }>();
  const p = useTheme();
  const t = useData((s) => s.day);
  const lockTime = useData((s) => s.settings.planLockTime ?? null);
  const identities = useData((s) => s.identities);
  const record = useDayRecord(day);
  const evidence = useDayEvidence(day);
  const planData = usePlanData();
  const items = useMemo(() => dayPlan(day, planData), [day, planData]);

  const status = statusOf(record, day, t);
  const isPast = day < t;
  const isFuture = day > t;
  const goals = record?.goals ?? [];
  const locked = trackersLocked(day, t, clockTime(), lockTime);
  const focus = identities.find((i) => i.id === record?.focusIdentityId);
  const hasPlan = !!record?.intention || goals.length > 0;
  const colorOf = (id: string) => accentFor(p, identities.find((i) => i.id === id)?.accent).base;

  const arrow = (dir: -1 | 1) => {
    const Icon = dir === -1 ? ChevronLeft : ChevronRight;
    return (
      <Pressable onPress={() => router.setParams({ day: addDays(day, dir) })} hitSlop={8} accessibilityRole="button" accessibilityLabel={dir === -1 ? 'Previous day' : 'Next day'} className="p-2">
        <Icon size={22} color={p.text} strokeWidth={ICON_STROKE} />
      </Pressable>
    );
  };

  return (
    <Screen
      modal
      header={<NavHeader back={false} left={<HeaderAction label="Close" onPress={() => router.back()} />} right={<>{arrow(-1)}{arrow(1)}</>} />}>
      <View className="gap-2">
        <Row className="justify-between">
          <Text className="font-body text-body-sm text-muted">{relative(day, t) ?? fmt.dowShort(day)}</Text>
          <StatusPill p={p} status={status} />
        </Row>
        <Text className="font-heading text-display-md text-ink">{fmt.full(day)}</Text>
      </View>

      <Card className="gap-4">
        <Row className="justify-between">
          <Overline>{isPast ? 'Planned vs. what happened' : 'The plan'}</Overline>
          {hasPlan && !isPast ? <HeaderAction label="Edit" onPress={() => go('/day/[day]/start', day)} /> : null}
        </Row>
        {!hasPlan ? (
          <View className="gap-3">
            <Text className="font-body text-body-sm text-muted">
              {isPast ? 'No win was planned for this day.' : 'Nothing planned yet. Pick the trackers that would make it a win.'}
            </Text>
            {!isPast ? <Button kind="secondary" label={isFuture ? 'Plan this day' : 'Plan today'} onPress={() => go('/day/[day]/start', day)} /> : null}
          </View>
        ) : (
          <>
            {record?.intention ? (
              <Row className="gap-3">
                {focus ? <Avatar marker={focus.marker} tint={accentFor(p, focus.accent).tint} size={32} /> : null}
                <Text className="flex-1 font-heading text-heading-card text-ink">{record.intention}</Text>
              </Row>
            ) : null}
            {goals.length ? <GoalList goals={goals} planned={isFuture} /> : null}
            {goals.length && !isFuture ? (
              <Row className="gap-1.5">
                {locked ? <Lock size={13} color={p.textMuted} strokeWidth={ICON_STROKE} /> : null}
                <Text className="font-body text-caption text-muted">
                  {isPast
                    ? record?.trackedResult === 'won' ? 'Every tracker hit.' : 'Not every tracker was hit.'
                    : locked && lockTime ? `Trackers locked at ${formatTime(lockTime)} so the target can’t move.` : lockTime ? `You can change the trackers until ${formatTime(lockTime)}.` : 'Every tracker hit wins the day.'}
                </Text>
              </Row>
            ) : null}
          </>
        )}
      </Card>

      {items.length ? (
        <Card className="gap-3">
          <Overline>Scheduled</Overline>
          {items.map((i) => {
            const done = i.status === 'done';
            const missed = i.status === 'skipped' || (isPast && i.status === 'planned');
            return (
              <Row key={i.plan.id} className="gap-3">
                <View className={cx('h-6 w-6 items-center justify-center rounded-full', done ? 'bg-accent' : 'bg-chip')}>
                  {done ? <Check size={13} color={p.onAccent} strokeWidth={3} /> : missed ? <Minus size={13} color={p.textMuted} strokeWidth={3} /> : null}
                </View>
                <Text className={cx('flex-1 font-body-semibold text-body-sm', missed ? 'text-muted' : 'text-ink')}>{i.title}</Text>
                <Text className="font-body text-caption text-muted">
                  {done ? 'Kept' : i.status === 'skipped' ? 'Not today' : isPast ? 'Missed' : i.time ? formatTime(i.time) : 'Anytime'}
                </Text>
              </Row>
            );
          })}
        </Card>
      ) : null}

      {!isFuture && evidence.wins.length ? (
        <Card className="gap-2">
          <Overline>Also won that day</Overline>
          {evidence.wins.map((w, i) => (
            <Row key={i} className="gap-2.5">
              <View className="h-2 w-2 rounded-full" style={{ backgroundColor: colorOf(w.identityId) }} />
              <Text className="flex-1 font-body text-body-sm text-ink">{w.text}</Text>
            </Row>
          ))}
        </Card>
      ) : null}

      {record?.reflection ? (
        <Card className="gap-1">
          <Overline>Looking back</Overline>
          <Text className="font-body text-body-md text-ink">{record.reflection}</Text>
        </Card>
      ) : null}

      {!isFuture && (record?.intention || goals.length) && !record?.reviewedAt ? (
        <Button kind="secondary" label={isPast ? 'Review this day' : 'Review today'} onPress={() => go('/day/[day]/review', day)} />
      ) : null}
    </Screen>
  );
}
