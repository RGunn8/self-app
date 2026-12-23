import { router, useLocalSearchParams } from 'expo-router';
import { ArrowDown, ArrowUp, Check, ChevronLeft, ChevronRight, Lock, Minus, Plus } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { GoalList } from '@/features/days/components/GoalList';
import { formatSteps, statusOf, trackersLocked } from '@/features/days/domain';
import { useDayEvidence, useDayRecord, useIdentitySteps } from '@/features/days/views';
import { logByDay } from '@/features/logging/domain';
import { TrackSection, useTrackRows } from '@/features/metrics/components/TrackSection';
import { formatAmount } from '@/features/metrics/domain';
import { dayLoad } from '@/features/planning/budget';
import { budgetItems, useDayHours, useSystemMins } from '@/features/planning/budgetStore';
import { BudgetMeter } from '@/features/planning/components/BudgetMeter';
import { claimedMetricIds, dayLayoutOf, formatTime, groupDayPlans, metricIdsForPlan, moveOne, orderedDayPlan } from '@/features/planning/domain';
import { plansRepo } from '@/features/planning/repo';
import { usePlanData } from '@/features/planning/views';
import { Avatar, Button, Card, HeaderAction, ICON_STROKE, ListRow, NavHeader, Overline, Pill, Row, Screen } from '@/shared/components/ui';
import { cx } from '@/shared/lib/cx';
import { addDays, clockTime, fmt, parseDay } from '@/shared/lib/dates';
import { useData } from '@/shared/store/data';
import { accentFor, type Palette, useTheme } from '@/shared/theme';

const go = (pathname: '/day/[day]/start' | '/day/[day]/review', day: string) => router.push({ pathname, params: { day } });

function relative(day: string, t: string) {
  if (day === t) return 'Today';
  if (day === addDays(t, 1)) return 'Tomorrow';
  if (day === addDays(t, -1)) return 'Yesterday';
  return null;
}

function StatusPill({ p, status, steps }: { p: Palette; status: ReturnType<typeof statusOf>; steps: number | null }) {
  if (status === 'rated' && steps !== null) return <Pill label={steps === 0 ? 'Rest day' : formatSteps(steps)} bg={steps ? p.accent : p.chip} fg={steps ? p.onAccent : p.textMuted} />;
  if (status === 'open') return <Pill label="In play" bg={p.chip} fg={p.text} />;
  if (status === 'future') return <Pill label="Ahead" bg={p.chip} fg={p.textMuted} />;
  return null;
}

/** Moves an anytime plan one place up or down in reorder mode. */
function MoveButton({ dir, disabled, onPress, title }: { dir: -1 | 1; disabled: boolean; onPress: () => void; title: string }) {
  const p = useTheme();
  const Icon = dir === -1 ? ArrowUp : ArrowDown;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={`Move ${title} ${dir === -1 ? 'up' : 'down'}`}
      className="h-9 w-9 items-center justify-center rounded-full bg-chip"
      style={disabled ? { opacity: 0.35 } : null}>
      <Icon size={18} color={p.text} strokeWidth={ICON_STROKE} />
    </Pressable>
  );
}

/** One day: the plan beforehand; the plan against what actually happened afterwards. */
export default function DayScreen() {
  const { day } = useLocalSearchParams<{ day: string }>();
  const p = useTheme();
  const t = useData((s) => s.day);
  const lockTime = useData((s) => s.settings.planLockTime ?? null);
  const planning = useData((s) => s.settings.planningEnabled);
  const layout = dayLayoutOf(useData((s) => s.settings.dayLayout));
  const custom = useData((s) => s.settings.daySections ?? null);
  const identities = useData((s) => s.identities);
  const steps = useData((s) => s.steps);
  const metrics = useData((s) => s.metrics);
  const record = useDayRecord(day);
  const evidence = useDayEvidence(day);
  const moved = useIdentitySteps(day);
  const planData = usePlanData();
  const items = useMemo(() => orderedDayPlan(day, planData, layout), [day, planData, layout]);
  const systemMins = useSystemMins();
  const hours = useDayHours(day);
  const load = dayLoad(budgetItems(items, systemMins));
  const live = identities.filter((i) => i.archivedAt === null);
  const grouped = groupDayPlans(items, layout, live, custom);
  const trackRows = useTrackRows();
  const claimed = claimedMetricIds(items, steps);
  const leftoverToday = day === t && trackRows.some((r) => !claimed.has(r.m.id));
  const snapshot = useData();
  const pastLog = useMemo(
    () =>
      day < t
        ? logByDay({
            entries: snapshot.entries,
            metrics: snapshot.metrics,
            links: snapshot.links,
            completions: snapshot.completions,
            systems: snapshot.systems,
            systemIdentities: snapshot.systemIdentities,
          }).get(day)
        : undefined,
    [day, t, snapshot.entries, snapshot.metrics, snapshot.links, snapshot.completions, snapshot.systems, snapshot.systemIdentities],
  );

  const status = statusOf(record, day, t);
  const isPast = day < t;
  const isFuture = day > t;
  const goals = record?.goals ?? [];
  const locked = trackersLocked(day, t, clockTime(), lockTime);
  const focus = identities.find((i) => i.id === record?.focusIdentityId);
  const hasPlan = !!record?.intention || goals.length > 0;
  const colorOf = (id: string | undefined) => accentFor(p, identities.find((i) => i.id === id)?.accent).base;
  const counted = items.filter((i) => i.status !== 'skipped');
  // A list can be put in any order. Other layouts keep timed plans on the clock and reorder anytime ones.
  const [reordering, setReordering] = useState(false);
  const reorderIds = layout === 'list' ? items.filter((i) => i.status !== 'skipped').map((i) => i.plan.id) : items.filter((i) => !i.time).map((i) => i.plan.id);
  const canReorder = !isPast && reorderIds.length > 1;
  const move = (id: string, dir: -1 | 1) => plansRepo.reorder(moveOne(reorderIds, id, dir));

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
          <Text className="font-body text-body-sm text-muted">{relative(day, t) ? `${relative(day, t)} · ${fmt.short(day)}` : fmt.long(day)}</Text>
          <StatusPill p={p} status={status} steps={record?.steps ?? null} />
        </Row>
        <Text className="font-heading text-display-lg text-ink">{fmt.dayName(parseDay(day).getDay())}</Text>
        {planning && counted.length ? (
          <View className="pt-1">
            <BudgetMeter load={load} hours={hours} note={isPast && evidence.planned ? `${evidence.kept} of ${evidence.planned} plans kept` : undefined} />
          </View>
        ) : null}
        {isPast ? <Text className="font-body text-caption text-muted">This day has passed. You can look, but not change the plan.</Text> : null}
      </View>

      <View className="gap-3">
        <Row className="justify-between">
          <Overline>{isPast ? 'The intention' : 'Intention for the day'}</Overline>
          {hasPlan && !isPast ? <HeaderAction label="Edit" onPress={() => go('/day/[day]/start', day)} /> : null}
        </Row>
        {!hasPlan ? (
          <Card className="gap-3">
            <Text className="font-body text-body-sm text-muted">
              {isPast ? 'No step was planned for this day.' : 'Nothing set yet. Say what would be a step forward, or pick trackers as targets.'}
            </Text>
            {!isPast ? <Button kind="secondary" label={isFuture ? 'Set this day’s intention' : 'Set today’s intention'} onPress={() => go('/day/[day]/start', day)} /> : null}
          </Card>
        ) : (
          <Card className="gap-4">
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
                <Text className="flex-1 font-body text-caption text-muted">
                  {isPast
                    ? record?.allMet ? 'Every target hit.' : `${goals.filter((g) => g.met).length} of ${goals.length} targets hit.`
                    : locked && lockTime ? `Targets locked at ${formatTime(lockTime)} so they can’t move.` : lockTime ? `You can change the targets until ${formatTime(lockTime)}.` : 'Hitting your targets gives tonight’s rating a head start.'}
                </Text>
              </Row>
            ) : null}
          </Card>
        )}
      </View>

      {planning && (items.length || !isPast) ? (
        <View className="gap-2">
          <Row className="justify-between">
            <Overline>Plans</Overline>
            {canReorder ? <HeaderAction label={reordering ? 'Done' : 'Reorder'} bold={reordering} onPress={() => setReordering(!reordering)} /> : null}
          </Row>
          {reordering && canReorder ? (
            <Text className="font-body text-caption text-muted">{layout === 'list' ? 'Move plans into the order you want.' : 'Plans with a time stay in time order. Move the anytime ones.'}</Text>
          ) : null}
          {grouped.map((g) => (
            <View key={g.key} className="gap-2">
              {g.label ? <Overline>{g.label}</Overline> : null}
              {g.items.map((i) => {
                const done = i.status === 'done';
                const missed = i.status === 'skipped' || (isPast && i.status === 'planned');
                const color = colorOf(i.identityIds[0]);
                const who = i.identityIds.map((id) => identities.find((x) => x.id === id)?.name).filter(Boolean).join(' · ');
                const logs = metricIdsForPlan(i, steps)
                  .map((id) => metrics.find((m) => m.id === id)?.name)
                  .filter((name): name is string => !!name);
                const at = reorderIds.indexOf(i.plan.id);
                const movable = reordering && canReorder && at >= 0;
                return (
                  <Pressable
                    key={i.plan.id}
                    onPress={() => router.push({ pathname: '/plan/edit/[id]', params: { id: i.plan.id } })}
                    disabled={isPast || done || (reordering && canReorder)}
                    accessibilityRole="button"
                    accessibilityHint={isPast || done ? undefined : 'Change time or day'}
                    className="flex-row items-center gap-3 rounded-md bg-card px-4 py-3"
                    style={missed ? { opacity: 0.6 } : null}>
                    <View className="h-7 w-7 items-center justify-center rounded-full border-2" style={{ borderColor: color, backgroundColor: done ? color : 'transparent' }}>
                      {done ? <Check size={16} color={p.onAccent} strokeWidth={ICON_STROKE} /> : missed ? <Minus size={14} color={p.textMuted} strokeWidth={3} /> : null}
                    </View>
                    <View className="flex-1 gap-0.5">
                      <Text className={cx('font-body-bold text-[15px]', missed ? 'text-muted' : 'text-ink')}>{i.title}</Text>
                      {who ? (
                        <Text numberOfLines={1} className="font-body text-caption text-muted">
                          {who}
                        </Text>
                      ) : null}
                      {logs.length ? (
                        <Text numberOfLines={1} className="font-body text-caption text-muted">
                          Logs {logs.join(' · ')}
                        </Text>
                      ) : null}
                    </View>
                    {movable ? (
                      <Row className="gap-1">
                        <MoveButton dir={-1} disabled={at === 0} onPress={() => move(i.plan.id, -1)} title={i.title} />
                        <MoveButton dir={1} disabled={at === reorderIds.length - 1} onPress={() => move(i.plan.id, 1)} title={i.title} />
                      </Row>
                    ) : (
                      <View className="rounded-pill bg-chip px-2 py-[3px]">
                        <Text className="font-body-semibold text-caption text-muted">
                          {done ? 'Kept' : i.status === 'skipped' ? 'Not today' : isPast ? 'Missed' : i.time ? formatTime(i.time) : 'Anytime'}
                        </Text>
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </View>
          ))}
          {items.filter((i) => i.status === 'skipped').map((i) => (
            <Pressable
              key={i.plan.id}
              onPress={() => router.push({ pathname: '/plan/edit/[id]', params: { id: i.plan.id } })}
              disabled={isPast}
              accessibilityRole="button"
              className="flex-row items-center gap-3 rounded-md bg-card px-4 py-3"
              style={{ opacity: 0.6 }}>
              <View className="h-7 w-7 items-center justify-center rounded-full border-2" style={{ borderColor: colorOf(i.identityIds[0]) }}>
                <Minus size={14} color={p.textMuted} strokeWidth={3} />
              </View>
              <Text className="flex-1 font-body-bold text-[15px] text-muted">{i.title}</Text>
              <View className="rounded-pill bg-chip px-2 py-[3px]">
                <Text className="font-body-semibold text-caption text-muted">Not today</Text>
              </View>
            </Pressable>
          ))}
          {!isPast && items.length === 0 ? <Text className="font-body text-body-sm text-muted">Nothing yet. One or two wins is plenty.</Text> : null}
          {!isPast ? (
            <Pressable
              onPress={() => router.push({ pathname: '/plan/[day]', params: { day } })}
              accessibilityRole="button"
              className="flex-row items-center gap-2 self-start py-1">
              <Plus size={18} color={p.textMuted} strokeWidth={ICON_STROKE} />
              <Text className="font-body-semibold text-label text-muted">Add to {relative(day, t)?.toLowerCase() ?? 'this day'}</Text>
            </Pressable>
          ) : null}
          {leftoverToday ? <TrackSection hideMetricIds={claimed} title="Still to log" showLog={false} /> : null}
        </View>
      ) : leftoverToday ? (
        <TrackSection hideMetricIds={claimed} title="Still to log" />
      ) : null}

      {isPast && pastLog?.entries.length ? (
        <View className="gap-2">
          <Overline>Tracked</Overline>
          {pastLog.entries.map(({ entry, metric, identityIds }) => (
            <ListRow
              key={entry.id}
              left={<View className="h-[10px] w-[10px] rounded-full" style={{ backgroundColor: colorOf(identityIds[0]) }} />}
              title={metric.name}
              sub={`${entry.systemCompletionId ? 'System' : 'Manual'} · ${fmt.time(entry.loggedAt)}`}
              onPress={() => router.push(`/entry/${entry.id}`)}
              right={<Text className="text-label text-ink font-body-bold">{formatAmount(entry.value, metric.unit)}</Text>}
            />
          ))}
        </View>
      ) : null}

      {!isFuture && evidence.wins.length ? (
        <Card className="gap-2">
          <Overline>Wins that day</Overline>
          {evidence.wins.map((w, i) => (
            <Row key={i} className="gap-2.5">
              <View className="h-2 w-2 rounded-full" style={{ backgroundColor: colorOf(w.identityId) }} />
              <Text className="flex-1 font-body text-body-sm text-ink">{w.text}</Text>
            </Row>
          ))}
        </Card>
      ) : null}

      {moved.length ? (
        <Card className="gap-3">
          <Overline>Steps by identity</Overline>
          {moved.map((m) => {
            const who = identities.find((i) => i.id === m.identityId);
            if (!who) return null;
            return (
              <Row key={m.id} className="gap-2.5">
                <View className="h-2 w-2 rounded-full" style={{ backgroundColor: colorOf(who.id) }} />
                <Text className="flex-1 font-body-semibold text-body-sm text-ink">{who.name}</Text>
                <Text className="font-body text-body-sm text-muted">{formatSteps(m.steps)}</Text>
              </Row>
            );
          })}
        </Card>
      ) : null}

      {record?.reflection ? (
        <Card className="gap-1">
          <Overline>What helped</Overline>
          <Text className="font-body text-body-md text-ink">{record.reflection}</Text>
        </Card>
      ) : null}

      {!isFuture && (record?.intention || goals.length) && !record?.reviewedAt ? (
        <Button kind="secondary" label={isPast ? 'Rate this day' : 'Rate today'} onPress={() => go('/day/[day]/review', day)} />
      ) : null}
    </Screen>
  );
}
