import { router } from 'expo-router';
import { Moon, Plus, Settings as Gear } from 'lucide-react-native';
import { useMemo } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SmallStepCard } from '@/features/days/components/SmallStepCard';
import { formatSteps, phaseOf, unreviewedYesterday } from '@/features/days/domain';
import { useDayRecord } from '@/features/days/views';
import { createIdentity } from '@/features/identities/actions';
import { CaptureBar } from '@/features/journal/components/CaptureBar';
import { VotesThisWeek } from '@/features/identities/components/VotesThisWeek';
import { TrackSection } from '@/features/metrics/components/TrackSection';
import { dayLoad } from '@/features/planning/budget';
import { budgetItems, useDayHours, useSystemMins } from '@/features/planning/budgetStore';
import { BudgetMeter } from '@/features/planning/components/BudgetMeter';
import { CarryCard, type CarryRow, DayClearCard, NextWinCard, WeekPromptCard } from '@/features/planning/components/HomeCards';
import { PlanRow } from '@/features/planning/components/PlanRow';
import { useDismissal, useGuideSeen } from '@/features/planning/dismissals';
import { bringToToday, letGo, moveToTomorrow } from '@/features/planning/actions';
import { DAY_SLOTS, dayPlan, daySlot, formatTime, fromYesterday, nextUp, planningPrompt, type PlanItem, suggestionsFor } from '@/features/planning/domain';
import { plansRepo } from '@/features/planning/repo';
import { usePlanData } from '@/features/planning/views';
import { moveTask, newTask, removeTask } from '@/features/tasks/actions';
import { NextTaskCard } from '@/features/tasks/components/NextTaskCard';
import { TaskRow } from '@/features/tasks/components/TaskRow';
import { formatMins, leftOver, tasksOn } from '@/features/tasks/domain';
import type { Task } from '@/features/tasks/model';
import { useTasks } from '@/features/tasks/store';
import { Button, Card, Chip, EmptyState, HeaderAction, ICON_STROKE, Overline, Pill, Row } from '@/shared/components/ui';
import { addDays, clockTime, fmt, greeting, today } from '@/shared/lib/dates';
import { useData } from '@/shared/store/data';
import { space, useTheme } from '@/shared/theme';

const startDay = (day: string) => router.push({ pathname: '/day/[day]/start', params: { day } });
const reviewDay = (day: string) => router.push({ pathname: '/day/[day]/review', params: { day } });

/** A plan or a task, side by side in the day's list. */
type Entry = { key: string; time: string | null; plan?: PlanItem; task?: Task };
const byTime = (a: Entry, b: Entry) => (a.time && b.time ? (a.time < b.time ? -1 : a.time > b.time ? 1 : 0) : a.time ? -1 : b.time ? 1 : 0);

/** A quiet dashed line with one action: the day's intention to set, or a day waiting to be closed. */
function Prompt({ text, action, onPress }: { text: string; action: string; onPress: () => void }) {
  return (
    <Row className="justify-between rounded-md border-[1.5px] border-dashed border-field-border px-4 py-3">
      <Text className="flex-1 font-body text-body-sm text-muted" numberOfLines={2}>
        {text}
      </Text>
      <HeaderAction label={action} onPress={onPress} />
    </Row>
  );
}

/**
 * Home: one next win at a time. The day's plan sits behind it, what's left from yesterday gets a
 * decision, and plans expire with the day so nothing piles up.
 */
export default function TodayScreen() {
  const p = useTheme();
  const insets = useSafeAreaInsets();
  const data = usePlanData();
  const userName = useData((s) => s.settings.userName);
  const planning = useData((s) => s.settings.planningEnabled);
  const [guideSeen, markGuideSeen] = useGuideSeen();
  const hasSystems = data.systems.length > 0;
  const live = data.identities.filter((i) => i.archivedAt === null);
  const hasIdentities = live.length > 0;
  const t = today();
  const record = useDayRecord(t);
  const unreviewed = useData((s) => unreviewedYesterday(s.days, t));
  const phase = phaseOf(record, new Date().getHours());

  const items = useMemo(() => dayPlan(t, data), [t, data]);
  const yesterday = useMemo(() => fromYesterday(t, data), [t, data]);
  const suggestions = useMemo(() => suggestionsFor(t, data).slice(0, 3), [t, data]);
  const prompt = useMemo(() => planningPrompt(t, data), [t, data]);
  const weekPrompt = prompt?.kind === 'week' ? prompt : null;
  const [weekDismissed, dismissWeek] = useDismissal(weekPrompt ? `week:${weekPrompt.weekStart}` : null);

  const allTasks = useTasks();
  const systemMins = useSystemMins();
  const hours = useDayHours(t);
  const tasks = useMemo(() => tasksOn(allTasks, t), [allTasks, t]);
  const oldTasks = useMemo(() => leftOver(allTasks, t), [allTasks, t]);
  const asEntry = (x: PlanItem | Task): Entry => ('plan' in x ? { key: x.plan.id, time: x.time, plan: x } : { key: x.id, time: x.time, task: x });

  const skipped = items.filter((i) => i.status === 'skipped');
  // Plans and tasks together: timed ones by time, then anytime ones, plans before tasks.
  const open = [...items.filter((i) => i.status === 'planned'), ...tasks.filter((x) => x.status === 'open')].map(asEntry).sort(byTime);
  const done = [...items.filter((i) => i.status === 'done'), ...tasks.filter((x) => x.status === 'done')].map(asEntry);
  const counted = open.length + done.length;
  const total = items.length + tasks.length;
  const up = nextUp(open, clockTime());
  const grouped = DAY_SLOTS.map((slot) => ({
    slot,
    open: open.filter((e) => daySlot(e.time) === slot),
    done: done.filter((e) => daySlot(e.time) === slot),
  })).filter((g) => g.open.length + g.done.length > 0);
  const load = dayLoad(budgetItems(items, tasks, systemMins));

  const carry: CarryRow[] = [
    ...yesterday.map((c) => ({
      key: c.plan.id,
      title: c.title,
      meta: c.time ? formatTime(c.time) : null,
      options: [
        { label: 'Today', onPress: () => bringToToday([c]) },
        { label: 'Tomorrow', onPress: () => moveToTomorrow(c) },
        { label: 'Let go', onPress: () => letGo(c) },
      ],
    })),
    ...oldTasks.map((c) => ({
      key: c.id,
      title: c.title,
      meta: c.mins !== null ? formatMins(c.mins) : null,
      options: [
        { label: 'Today', onPress: () => moveTask(c, t) },
        { label: 'Tomorrow', onPress: () => moveTask(c, addDays(t, 1)) },
        { label: 'Someday', onPress: () => moveTask(c, null) },
        { label: 'Let go', onPress: () => removeTask(c) },
      ],
    })),
  ];
  const row = (e: Entry) => (e.plan ? <PlanRow key={e.key} item={e.plan} /> : <TaskRow key={e.key} task={e.task!} />);

  const tomorrow = addDays(t, 1);
  const addToday = () => router.push({ pathname: '/plan/[day]', params: { day: t } });
  const openGuide = () => {
    markGuideSeen();
    router.push('/plan/guide');
  };

  return (
    <View className="flex-1 bg-bg" style={{ paddingTop: insets.top + space.md }}>
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" contentContainerClassName="px-gutter gap-4" contentContainerStyle={{ paddingBottom: insets.bottom + 220 }}>
        {planning && weekPrompt && !weekDismissed ? <WeekPromptCard prompt={weekPrompt} today={t} onDismiss={dismissWeek} /> : null}

        <View className="gap-1">
          <Row className="justify-between">
            <Text numberOfLines={1} className="flex-1 font-body text-body-sm text-muted">
              {greeting()}
              {userName ? `, ${userName}` : ''} · {fmt.dowShort(t)}
            </Text>
            <Row className="gap-1">
              {hasIdentities ? (
                <Pressable onPress={() => reviewDay(t)} accessibilityRole="button" accessibilityLabel="Wrap up your day" className="p-2">
                  <Moon size={22} color={p.accentText} strokeWidth={ICON_STROKE} />
                </Pressable>
              ) : null}
              <Pressable onPress={() => router.push('/settings')} accessibilityRole="button" accessibilityLabel="Settings" className="p-2">
                <Gear size={22} color={p.textMuted} strokeWidth={ICON_STROKE} />
              </Pressable>
            </Row>
          </Row>
          <Row className="justify-between">
            <Text className="font-heading text-display-lg text-ink">Today</Text>
          </Row>
          {hasIdentities && planning && total > 0 ? (
            <Card className="gap-1 p-[18px]">
              <Text className="font-heading text-heading-card text-ink">
                {done.length} of {total}
              </Text>
              <Text className="font-body text-body-sm text-muted">
                {open.length === 0 ? 'Everything planned is done.' : `${open.length} left${up ? `, next: ${up.item.plan?.title ?? up.item.task?.title}` : ''}`}
              </Text>
            </Card>
          ) : null}
          {hasIdentities ? <VotesThisWeek /> : null}
          {record?.intention ? (
            <Pressable onPress={() => startDay(t)} accessibilityRole="button" accessibilityHint="Edit today’s intention" className="flex-row items-baseline gap-1.5 pt-0.5">
              <Text className="font-body-semibold text-body-sm text-muted">Intention</Text>
              <Text className="flex-1 font-body-semibold text-body-sm text-ink">{record.intention}</Text>
            </Pressable>
          ) : null}
        </View>

        {!hasIdentities ? (
          <EmptyState title="Start with an identity" body="Your days are won as the person you want to become. Create an identity first." action={<Button label="Create an identity" onPress={createIdentity} />} />
        ) : null}


        {hasIdentities && unreviewed ? <Prompt text={`Yesterday: “${unreviewed.intention}”. How far did you get?`} action="Review" onPress={() => reviewDay(unreviewed.day)} /> : null}

        {hasIdentities && phase === 'start' && !record?.intention ? (
          <Prompt text="What would be a step forward today? One sentence is enough." action="Set intention" onPress={() => startDay(t)} />
        ) : null}
        {hasIdentities && phase === 'review' && (up || !total || !planning) ? (
          <Prompt text="Evening. Look back at what happened and rate how far you got." action="Wrap up" onPress={() => reviewDay(t)} />
        ) : null}
        {hasIdentities && phase === 'done' ? (
          <Pressable onPress={() => reviewDay(t)} accessibilityRole="button" accessibilityHint="Change today’s rating" className="flex-row items-center gap-2">
            <Pill label={record!.steps === 0 ? 'Rest day' : `${formatSteps(record!.steps!)} forward`} bg={record!.steps ? p.accent : p.chip} fg={record!.steps ? p.onAccent : p.textMuted} />
            <Text className="flex-1 font-body text-caption text-muted">Day wrapped up.</Text>
          </Pressable>
        ) : null}

        {hasIdentities ? <SmallStepCard /> : null}
        {hasIdentities ? <TrackSection /> : null}

        {/* Do: the day's plan. With planning off, Today is Track on its own. */}
        {planning && hasIdentities ? (
          <Row className="justify-between">
            <Row className="items-baseline gap-2">
              <Text className="font-heading text-display-xs text-ink">Do</Text>
              {counted > 0 ? (
                <Text className="font-body-semibold text-caption text-muted">
                  {counted} planned · {done.length} done
                </Text>
              ) : null}
            </Row>
            {total ? <HeaderAction label="Replan" onPress={addToday} /> : null}
          </Row>
        ) : null}
        {planning && hasIdentities && up?.item.plan ? <NextWinCard item={up.item.plan} earlier={up.earlier} /> : null}
        {planning && hasIdentities && up?.item.task ? <NextTaskCard task={up.item.task} earlier={up.earlier} /> : null}
        {planning && hasIdentities && !up && total ? <DayClearCard done={done.length} wrapped={phase === 'done'} onWrapUp={() => reviewDay(t)} /> : null}
        {planning && hasIdentities && carry.length ? <CarryCard rows={carry} /> : null}
        {planning && counted > 0 ? <BudgetMeter load={load} hours={hours} /> : null}

        {/* Planning is optional: with it off, Home is the day's intention and targets on their own. */}
        {planning && hasIdentities ? (
          <>
            {grouped.length ? (
              <View className="gap-4">
                {grouped.map((g) => (
                  <View key={g.slot} className="gap-2">
                    <Row className="justify-between">
                      <Overline>{g.slot}</Overline>
                      <Text className="font-body-semibold text-caption text-muted">
                        {g.done.length} of {g.open.length + g.done.length}
                      </Text>
                    </Row>
                    {g.open.map(row)}
                    {g.done.map(row)}
                  </View>
                ))}
                {skipped.length ? (
                  <View className="gap-2">
                    <Overline>Not today</Overline>
                    {skipped.map((i) => (
                      <PlanRow key={i.plan.id} item={i} />
                    ))}
                  </View>
                ) : null}
              </View>
            ) : null}

            {total ? (
              <Row className="gap-5">
                <Pressable onPress={addToday} accessibilityRole="button" className="flex-row items-center gap-2 py-1">
                  <Plus size={18} color={p.textMuted} strokeWidth={ICON_STROKE} />
                  <Text className="font-body-semibold text-label text-muted">Add to today</Text>
                </Pressable>
                <Pressable onPress={() => newTask(t)} accessibilityRole="button" className="flex-row items-center gap-2 py-1">
                  <Plus size={18} color={p.textMuted} strokeWidth={ICON_STROKE} />
                  <Text className="font-body-semibold text-label text-muted">New task</Text>
                </Pressable>
              </Row>
            ) : (
              <Card className="gap-3 p-5">
                <Text className="font-heading text-heading-card text-ink">Plan your day</Text>
                <Text className="font-body text-body-sm text-muted">Pick a few things that matter, and when you’ll do them. Leave room for the day to happen.</Text>
                {suggestions.length ? (
                  <Row className="flex-wrap">
                    {suggestions.map((s) => (
                      <Chip key={s.system.id} label={`+ ${s.system.name}`} onPress={() => plansRepo.addSession(s.system.id, t, s.time)} />
                    ))}
                  </Row>
                ) : null}
                <Button label="Plan today" onPress={addToday} />
                <Button kind="secondary" label="Say your day" onPress={() => router.push({ pathname: '/plan/voice/[day]', params: { day: t } })} />
                <Button kind="secondary" label="Add a task" onPress={() => newTask(t)} />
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
