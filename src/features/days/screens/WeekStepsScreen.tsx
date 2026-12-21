import { router, useLocalSearchParams } from 'expo-router';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { formatSteps, type ResolvedDay, type WeekDay } from '@/features/days/domain';
import { GoalList } from '@/features/days/components/GoalList';
import { WeekStrip } from '@/features/days/components/WeekStrip';
import { type DayEvidence, useSteps, useWeekEvidence } from '@/features/days/views';
import { Card, HeaderAction, ICON_STROKE, NavHeader, Overline, Pill, Row, Screen } from '@/shared/components/ui';
import { cx } from '@/shared/lib/cx';
import { addDays, fmt, today, weekStart as mondayOf } from '@/shared/lib/dates';
import { useData } from '@/shared/store/data';
import { accentFor, type Palette, useTheme } from '@/shared/theme';

const open = (pathname: '/day/[day]/review' | '/day/[day]/start', day: string) => router.push({ pathname, params: { day } });
const openDay = (day: string) => router.push({ pathname: '/day/[day]', params: { day } });

function statusPill(p: Palette, d: WeekDay) {
  if (d.steps !== null) return <Pill label={d.steps === 0 ? 'Rest day' : formatSteps(d.steps)} bg={d.steps ? p.accent : p.chip} fg={d.steps ? p.onAccent : p.textMuted} />;
  if (d.status === 'open') return <HeaderAction label="Rate it" onPress={() => open('/day/[day]/review', d.day)} />;
  return null;
}

function DayCard({ d, evidence, t }: { d: WeekDay; evidence: DayEvidence | undefined; t: string }) {
  const p = useTheme();
  const identities = useData((s) => s.identities);
  const colorOf = (id: string) => accentFor(p, identities.find((i) => i.id === id)?.accent).base;
  const focus = identities.find((i) => i.id === d.record?.focusIdentityId);
  const wins = evidence?.wins ?? [];
  // Records here come from useSteps, so they carry their resolved targets.
  const goals = (d.record as ResolvedDay | null)?.goals ?? [];
  return (
    <Card className="gap-2" onPress={() => openDay(d.day)}>
      <Row className="justify-between">
        <Text className="font-body-bold text-label text-muted">{d.day === t ? 'Today' : fmt.dowShort(d.day)}</Text>
        {statusPill(p, d)}
      </Row>
      {d.record?.intention ? (
        <Text className="font-heading text-heading-card text-ink">
          {focus ? `${focus.marker} ` : ''}
          {d.record.intention}
        </Text>
      ) : goals.length ? null : d.day >= t ? (
        <HeaderAction label={d.day === t ? 'Plan today' : 'Plan this day'} onPress={() => open('/day/[day]/start', d.day)} />
      ) : (
        <Text className="font-body text-body-sm text-muted">No intention set</Text>
      )}
      {d.record?.reflection ? <Text className="font-body text-body-sm text-muted">{d.record.reflection}</Text> : null}
      {goals.length ? <GoalList goals={goals} bars={false} /> : null}
      {evidence?.planned || wins.length ? (
        <View className="gap-1.5 pt-1">
          {evidence?.planned ? (
            <Text className="font-body-semibold text-caption text-muted">
              {evidence.kept} of {evidence.planned} {evidence.planned === 1 ? 'plan' : 'plans'} kept
            </Text>
          ) : null}
          {wins.map((w, i) => (
            <Row key={i} className="gap-2.5">
              <View className="h-2 w-2 rounded-full" style={{ backgroundColor: colorOf(w.identityId) }} />
              <Text className={cx('flex-1 text-body-sm text-ink', w.kind === 'daily' ? 'font-body' : 'font-body-semibold')}>{w.text}</Text>
            </Row>
          ))}
        </View>
      ) : null}
    </Card>
  );
}

/** The week's steps and each day's intention, rating and evidence, with earlier weeks a tap away. */
export default function WeekStepsScreen() {
  const { weekStart } = useLocalSearchParams<{ weekStart: string }>();
  const p = useTheme();
  const t = useData((s) => s.day);
  const ws = /^\d{4}-\d{2}-\d{2}$/.test(weekStart ?? '') ? mondayOf(weekStart) : mondayOf(t);
  const { week, recent, allTime } = useSteps(ws);
  const evidence = useWeekEvidence(ws);
  const isCurrent = ws === mondayOf(today());
  const go = (key: string) => router.setParams({ weekStart: key });
  // Calendar order, future days included: this is where days ahead get planned.
  const shown = week.days;
  const nextWeekLimit = addDays(mondayOf(today()), 7);

  const arrow = (dir: -1 | 1) => {
    // One week ahead is far enough to plan.
    const disabled = dir === 1 && ws >= nextWeekLimit;
    const Icon = dir === -1 ? ChevronLeft : ChevronRight;
    return (
      <Pressable
        onPress={() => go(addDays(ws, 7 * dir))}
        disabled={disabled}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={dir === -1 ? 'Previous week' : 'Next week'}
        className={cx('p-2', disabled && 'opacity-30')}>
        <Icon size={22} color={p.text} strokeWidth={ICON_STROKE} />
      </Pressable>
    );
  };

  return (
    <Screen
      modal
      header={
        <NavHeader
          back={false}
          left={<HeaderAction label="Close" onPress={() => router.back()} />}
          right={
            <>
              {arrow(-1)}
              {arrow(1)}
            </>
          }
        />
      }>
      <View className="gap-2">
        <Text className="font-body text-body-sm text-muted">{isCurrent ? 'This week' : 'Week of'} · {fmt.span(ws, addDays(ws, 6))}</Text>
        <Text className="font-heading text-display-lg text-ink">Your steps</Text>
      </View>

      <Card className="gap-5">
        <Row className="items-end justify-between">
          <View>
            <Text className="font-heading text-metric-xl text-ink">{week.total}</Text>
            <Text className="font-body text-caption text-muted">
              {week.rated ? `steps forward over ${week.rated} ${week.rated === 1 ? 'day' : 'days'}` : isCurrent ? 'Rate tonight to start the week' : 'No days rated this week'}
            </Text>
          </View>
          <Text className="font-body-semibold text-caption text-muted">{formatSteps(allTime.total)} all time</Text>
        </Row>
        <WeekStrip days={week.days} today={t} onPressDay={(d) => openDay(d.day)} />
      </Card>

      <View className="gap-2">
        <Overline>Recent weeks</Overline>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2">
          {recent.map((w) => {
            const on = w.weekStart === ws;
            return (
              <Pressable
                key={w.weekStart}
                onPress={() => go(w.weekStart)}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                className={cx('items-center rounded-md px-4 py-2.5', on ? 'bg-selected' : 'bg-chip')}>
                <Text className={cx('font-body-bold text-[15px]', on ? 'text-on-selected' : 'text-ink')}>{w.total}</Text>
                <Text className={cx('font-body text-caption', on ? 'text-on-selected' : 'text-muted')}>{fmt.short(w.weekStart)}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <View className="gap-3">
        {shown.map((d) => (
          <DayCard key={d.day} d={d} evidence={evidence.get(d.day)} t={t} />
        ))}
      </View>
    </Screen>
  );
}
