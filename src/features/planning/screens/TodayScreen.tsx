import { router } from 'expo-router';
import { ArrowDown, ArrowUp, Plus } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { createIdentity } from '@/features/identities/actions';
import { CaptureBar } from '@/features/journal/components/CaptureBar';
import { TrackSection, useTrackRows } from '@/features/metrics/components/TrackSection';
import { useSystemViews } from '@/features/systems/views';
import { dayLoad } from '@/features/planning/budget';
import { budgetItems, useDayHours, useSystemMins } from '@/features/planning/budgetStore';
import { BudgetMeter } from '@/features/planning/components/BudgetMeter';
import { CarryCard, type CarryRow, WeekPromptCard } from '@/features/planning/components/HomeCards';
import { MvpTodayContent } from '@/features/planning/components/MvpTodayContent';
import { PlanBlock } from '@/features/planning/components/PlanRow';
import { TodayChrome } from '@/features/planning/components/TodayChrome';
import { useDismissal, useGuideSeen } from '@/features/planning/dismissals';
import { bringToToday, letGo, moveToTomorrow } from '@/features/planning/actions';
import {
  claimedMetricIds,
  dayLayoutOf,
  formatTime,
  fromYesterday,
  groupDayPlans,
  moveOne,
  mvpProgress,
  nextUp,
  orderedDayPlan,
  planningPrompt,
  suggestionsFor,
  type PlanData,
} from '@/features/planning/domain';
import { plansRepo } from '@/features/planning/repo';
import { usePlanData } from '@/features/planning/views';
import { toast } from '@/shared/components/toast';
import { Button, Card, Chip, EmptyState, HeaderAction, ICON_STROKE, Overline, Row } from '@/shared/components/ui';
import { addDays, clockTime, today } from '@/shared/lib/dates';
import { useData } from '@/shared/store/data';
import { space, useTheme } from '@/shared/theme';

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

function mvpProgressLine(day: string, data: PlanData): string | null {
  const { plannedDone, plannedTotal, dueCount } = mvpProgress(day, data);
  const parts: string[] = [];
  if (plannedTotal > 0) parts.push(`${plannedDone} of ${plannedTotal} done`);
  if (dueCount > 0) parts.push(`${dueCount} due`);
  return parts.length ? parts.join(' · ') : null;
}

/**
 * Home: one next win at a time. The day's plan sits behind it, what's left from yesterday gets a
 * decision, and plans expire with the day so nothing piles up.
 */
export default function TodayScreen() {
  const p = useTheme();
  const insets = useSafeAreaInsets();
  const data = usePlanData();
  const steps = useData((s) => s.steps);
  const planning = useData((s) => s.settings.planningEnabled);
  const advanced = useData((s) => s.settings.advancedPlanning ?? false);
  const layout = dayLayoutOf(useData((s) => s.settings.dayLayout));
  const custom = useData((s) => s.settings.daySections ?? null);
  const [guideSeen, markGuideSeen] = useGuideSeen();
  const hasSystems = data.systems.length > 0;
  const live = data.identities.filter((i) => i.archivedAt === null);
  const hasIdentities = live.length > 0;
  const t = today();
  const recovering = useSystemViews().some((v) => v.returnDay);

  const items = useMemo(() => orderedDayPlan(t, data, advanced ? layout : 'list'), [t, data, layout, advanced]);
  const yesterday = useMemo(() => fromYesterday(t, data), [t, data]);
  const suggestions = useMemo(() => suggestionsFor(t, data).slice(0, 3), [t, data]);
  const prompt = useMemo(() => planningPrompt(t, data), [t, data]);
  const weekPrompt = prompt?.kind === 'week' ? prompt : null;
  const [weekDismissed, dismissWeek] = useDismissal(weekPrompt ? `week:${weekPrompt.weekStart}` : null);

  const systemMins = useSystemMins();
  const hours = useDayHours(t);

  const skipped = items.filter((i) => i.status === 'skipped');
  const open = items.filter((i) => i.status === 'planned');
  const done = items.filter((i) => i.status === 'done');
  const counted = open.length + done.length;
  const total = items.length;
  const up = nextUp(open, clockTime());
  const grouped = groupDayPlans(items, layout, live, custom);
  const load = dayLoad(budgetItems(items, systemMins));
  const [reordering, setReordering] = useState(false);
  const listIds = grouped[0]?.items.map((i) => i.plan.id) ?? [];
  const canReorder = layout === 'list' && listIds.length > 1;
  const trackRows = useTrackRows();
  const claimed = claimedMetricIds(items, steps);
  const leftoverOpen = trackRows.filter((r) => !claimed.has(r.m.id) && !r.status.loggedToday);
  const leftoverLogged = trackRows.filter((r) => !claimed.has(r.m.id) && r.status.loggedToday);
  const leftoverCount = leftoverOpen.length + leftoverLogged.length;
  const identityDays =
    layout === 'identities'
      ? live
          .map((identity) => ({
            identity,
            items: grouped.find((g) => g.key === identity.id)?.items ?? [],
            leftover: leftoverOpen.filter((r) => r.who[0]?.id === identity.id).length + leftoverLogged.filter((r) => r.who[0]?.id === identity.id).length,
          }))
          .filter((g) => g.items.length > 0 || g.leftover > 0)
      : [];

  const carry: CarryRow[] = yesterday.map((c) => ({
    key: c.plan.id,
    title: c.title,
    meta: c.time ? formatTime(c.time) : null,
    options: [
      { label: 'Today', onPress: () => bringToToday([c]) },
      { label: 'Tomorrow', onPress: () => moveToTomorrow(c) },
      { label: 'Let go', onPress: () => letGo(c) },
    ],
  }));

  const tomorrow = addDays(t, 1);
  const addToday = () => router.push({ pathname: '/plan/[day]', params: { day: t } });
  const openGuide = () => {
    markGuideSeen();
    router.push('/plan/guide');
  };
  const move = (id: string, dir: -1 | 1) => plansRepo.reorder(moveOne(listIds, id, dir));

  const advancedProgress =
    hasIdentities && planning && total > 0
      ? recovering
        ? `${done.length} of ${total} planned${open.length === 0 ? ' · everything planned is done' : ` · ${open.length} left`}`
        : open.length === 0
          ? 'Everything planned is done.'
          : `${done.length} of ${total} done`
      : null;

  const mvpMode = planning && hasIdentities && !advanced;
  const progressLine = mvpMode ? mvpProgressLine(t, data) : advancedProgress;
  const showEveningShutdown = !!(up || !total || !planning);

  return (
    <View className="flex-1 bg-bg" style={{ paddingTop: insets.top + space.md }}>
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" contentContainerClassName="px-gutter gap-4" contentContainerStyle={{ paddingBottom: insets.bottom + 220 }}>
        {planning && advanced && weekPrompt && !weekDismissed ? <WeekPromptCard prompt={weekPrompt} today={t} onDismiss={dismissWeek} /> : null}

        <TodayChrome progressLine={progressLine} showEveningShutdown={showEveningShutdown} />

        {!hasIdentities ? (
          <EmptyState title="Start with an identity" body="Your days are won as the person you want to become. Create an identity first." action={<Button label="Create an identity" onPress={createIdentity} />} />
        ) : null}

        {!planning && hasIdentities ? <TrackSection /> : null}

        {mvpMode ? <MvpTodayContent /> : null}

        {planning && hasIdentities && advanced ? (
          <>
            {total || leftoverOpen.length ? (
              <Row className="justify-between">
                {leftoverOpen.length ? (
                  <Text className="font-body-semibold text-caption text-muted">{leftoverOpen.length} to log</Text>
                ) : (
                  <View />
                )}
                <Row className="gap-3">
                  {trackRows.length ? <HeaderAction label="+ Log" onPress={() => router.push('/log')} /> : null}
                  {canReorder ? <HeaderAction label={reordering ? 'Done' : 'Reorder'} bold={reordering} onPress={() => setReordering(!reordering)} /> : null}
                  {total ? <HeaderAction label="Replan" onPress={addToday} /> : null}
                </Row>
              </Row>
            ) : null}

            {layout === 'identities' ? (
              identityDays.length ? (
                <View className="gap-4">
                  {identityDays.map(({ identity, items: mine }) => (
                    <View key={identity.id} className="gap-2">
                      <Row className="justify-between">
                        <Overline>{identity.name}</Overline>
                        {mine.length ? (
                          <Text className="font-body-semibold text-caption text-muted">
                            {mine.filter((i) => i.status === 'done').length} of {mine.length}
                          </Text>
                        ) : null}
                      </Row>
                      {mine.map((i) => (
                        <PlanBlock key={i.plan.id} item={i} next={up?.item.plan.id === i.plan.id} />
                      ))}
                      <TrackSection hideMetricIds={claimed} title={null} identityId={identity.id} showLog={false} />
                    </View>
                  ))}
                </View>
              ) : leftoverCount ? (
                <TrackSection hideMetricIds={claimed} title="Still to log" showLog={false} />
              ) : null
            ) : grouped.length ? (
              <View className="gap-4">
                {grouped.map((g) => (
                  <View key={g.key} className="gap-2">
                    {g.label ? (
                      <Row className="justify-between">
                        <Overline>{g.label}</Overline>
                        <Text className="font-body-semibold text-caption text-muted">
                          {g.items.filter((i) => i.status === 'done').length} of {g.items.length}
                        </Text>
                      </Row>
                    ) : null}
                    {g.items.map((i) => {
                      const at = listIds.indexOf(i.plan.id);
                      const next = up?.item.plan.id === i.plan.id;
                      return reordering && canReorder ? (
                        <Row key={i.plan.id} className="gap-2">
                          <View className="flex-1">
                            <PlanBlock item={i} next={next} />
                          </View>
                          <MoveButton dir={-1} disabled={at <= 0} onPress={() => move(i.plan.id, -1)} title={i.title} />
                          <MoveButton dir={1} disabled={at === listIds.length - 1} onPress={() => move(i.plan.id, 1)} title={i.title} />
                        </Row>
                      ) : (
                        <PlanBlock key={i.plan.id} item={i} next={next} />
                      );
                    })}
                  </View>
                ))}
                {skipped.length ? (
                  <View className="gap-2">
                    <Overline>Not today</Overline>
                    {skipped.map((i) => (
                      <PlanBlock key={i.plan.id} item={i} />
                    ))}
                  </View>
                ) : null}
              </View>
            ) : null}

            {layout !== 'identities' && leftoverCount ? <TrackSection hideMetricIds={claimed} title="Still to log" showLog={false} /> : null}
            {layout === 'identities' && skipped.length ? (
              <View className="gap-2">
                <Overline>Not today</Overline>
                {skipped.map((i) => (
                  <PlanBlock key={i.plan.id} item={i} />
                ))}
              </View>
            ) : null}

            {carry.length ? <CarryCard rows={carry} /> : null}
            {counted > 0 ? <BudgetMeter load={load} hours={hours} /> : null}

            {total ? (
              <Pressable onPress={addToday} accessibilityRole="button" className="flex-row items-center gap-2 py-1">
                <Plus size={18} color={p.textMuted} strokeWidth={ICON_STROKE} />
                <Text className="font-body-semibold text-label text-muted">Add to today</Text>
              </Pressable>
            ) : (
              <Card className="gap-3 p-5">
                <Text className="font-heading text-heading-card text-ink">Plan your day</Text>
                <Text className="font-body text-body-sm text-muted">Pick a few things that matter, and when you’ll do them. Leave room for the day to happen.</Text>
                {suggestions.length ? (
                  <Row className="flex-wrap">
                    {suggestions.map((s) => (
                      <Chip
                        key={s.system.id}
                        label={`+ ${s.system.name}`}
                        onPress={() => {
                          const id = plansRepo.addSession(s.system.id, t, s.time);
                          if (!id) toast('Couldn’t add that system. Make sure it’s saved and linked to an identity.');
                        }}
                      />
                    ))}
                  </Row>
                ) : null}
                <Button label="Plan today" onPress={addToday} />
                <Button kind="secondary" label="Say your day" onPress={() => router.push({ pathname: '/plan/voice/[day]', params: { day: t } })} />
                {!hasSystems ? <Text className="font-body text-caption text-muted">Systems you create show up here as suggestions.</Text> : null}
              </Card>
            )}

            <Button kind="dashed" label="Plan tomorrow" onPress={() => router.push({ pathname: '/plan/[day]', params: { day: tomorrow } })} />
            <Button kind="secondary" label="See the week" onPress={() => router.push('/plan')} />
            <Pressable onPress={openGuide} accessibilityRole="button" className="items-center py-2">
              <Text className="font-body-semibold text-caption text-muted">{guideSeen ? 'How planning works' : 'New to planning? See how it works'}</Text>
            </Pressable>
          </>
        ) : null}
      </ScrollView>
      {hasIdentities ? <CaptureBar /> : null}
    </View>
  );
}