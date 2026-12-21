import { router } from 'expo-router';
import { Check, ChevronDown, ChevronLeft, ChevronRight, Plus } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { completeIntention, openSession, reopenIntention } from '@/features/planning/actions';
import { dayLoad } from '@/features/planning/budget';
import { budgetItems, useSystemMins } from '@/features/planning/budgetStore';
import { DraggableTask, DragScreen, DragToDayProvider, useDropZone, useZoneRef } from '@/features/planning/components/DragToDay';
import { MonthView } from '@/features/planning/components/MonthView';
import { dayPlan, formatTime, type PlanItem } from '@/features/planning/domain';
import { setPlanView, usePlanView } from '@/features/planning/viewPrefs';
import { usePlanData } from '@/features/planning/views';
import { newTask, openTask, toggleTask } from '@/features/tasks/actions';
import { TaskRow } from '@/features/tasks/components/TaskRow';
import { formatMins, someday, tasksOn } from '@/features/tasks/domain';
import type { Task } from '@/features/tasks/model';
import { useTasks } from '@/features/tasks/store';
import { Button, Card, HeaderAction, ICON_STROKE, NavHeader, Overline, Pill, Row, Screen, Segmented } from '@/shared/components/ui';
import { addDays, diffDays, fmt, parseDay, today, weekStart } from '@/shared/lib/dates';
import { cx } from '@/shared/lib/cx';
import { useData } from '@/shared/store/data';
import { accentFor, useTheme } from '@/shared/theme';

/** How far ahead the week arrows go. */
const WEEKS_AHEAD = 8;

const weekLabel = (ws: string, thisWeek: string) => {
  const off = Math.round(diffDays(ws, thisWeek) / 7);
  return off === 0 ? 'This week' : off === 1 ? 'Next week' : off === -1 ? 'Last week' : `Week of ${fmt.short(ws)}`;
};

/** "3 things · 1h 20m": how much is on a day, with the time its tasks add up to. */
const countLabel = (items: PlanItem[], tasks: Task[], systemMins: (id: string | null) => number | null) => {
  const n = items.filter((i) => i.status !== 'skipped').length + tasks.length;
  const mins = dayLoad(budgetItems(items, tasks, systemMins)).mins;
  return n === 0 ? 'Open' : `${n} ${n === 1 ? 'thing' : 'things'}${mins ? ` · ${formatMins(mins)}` : ''}`;
};

/** One line of a day's page: the circle does it (today only), the title opens the plan. */
function NotepadRow({ item, isToday, past }: { item: PlanItem; isToday: boolean; past: boolean }) {
  const p = useTheme();
  const identities = useData((s) => s.identities);
  const acc = accentFor(p, identities.find((i) => i.id === item.identityIds[0])?.accent);
  const done = item.status === 'done';
  const skipped = item.status === 'skipped';
  const toggle = () => {
    if (item.kind === 'system') return openSession(item);
    if (done) return reopenIntention(item);
    completeIntention(item);
  };
  return (
    <Row className="min-h-[44px] gap-3 border-b border-divider" style={skipped ? { opacity: 0.55 } : null}>
      <Pressable
        onPress={toggle}
        disabled={!isToday}
        hitSlop={8}
        accessibilityRole={item.kind === 'system' ? 'button' : 'checkbox'}
        accessibilityLabel={item.kind === 'system' ? `Open ${item.title}` : item.title}
        accessibilityState={item.kind === 'system' ? { disabled: !isToday } : { checked: done, disabled: !isToday }}
        className="h-[22px] w-[22px] items-center justify-center rounded-full border-2"
        style={{
          borderColor: acc.base,
          backgroundColor: done ? acc.base : 'transparent',
        }}>
        {done ? <Check size={13} color={p.onAccent} strokeWidth={ICON_STROKE} /> : null}
      </Pressable>
      <Pressable
        onPress={() =>
          router.push({
            pathname: '/plan/edit/[id]',
            params: { id: item.plan.id },
          })
        }
        disabled={done || past}
        accessibilityRole="button"
        accessibilityHint="Change time or day"
        className="flex-1 flex-row items-center justify-between gap-2 py-2">
        <Text numberOfLines={1} className={cx('flex-1 font-body-semibold text-[15px]', done ? 'text-muted line-through' : 'text-ink')}>
          {item.title}
        </Text>
        <Text className="font-body text-caption text-muted">{skipped ? 'Not today' : item.time ? formatTime(item.time) : 'Anytime'}</Text>
      </Pressable>
    </Row>
  );
}

/** A task on a day's page: the circle finishes it (not on days ahead), the title opens it. */
function TaskLine({ task, canToggle }: { task: Task; canToggle: boolean }) {
  const p = useTheme();
  const identities = useData((s) => s.identities);
  const who = identities.find((i) => i.id === task.identityIds[0]);
  const color = who ? accentFor(p, who.accent).base : p.neutral[600];
  const done = task.status === 'done';
  return (
    <Row className="min-h-[44px] gap-3 border-b border-divider">
      <Pressable
        onPress={() => toggleTask(task)}
        disabled={!canToggle}
        hitSlop={8}
        accessibilityRole="checkbox"
        accessibilityLabel={task.title}
        accessibilityState={{ checked: done, disabled: !canToggle }}
        className="h-[22px] w-[22px] items-center justify-center rounded-full border-2"
        style={{
          borderColor: color,
          backgroundColor: done ? color : 'transparent',
        }}>
        {done ? <Check size={13} color={p.onAccent} strokeWidth={ICON_STROKE} /> : null}
      </Pressable>
      <Pressable
        onPress={() => openTask(task)}
        accessibilityRole="button"
        accessibilityHint="Edit this task"
        className="flex-1 flex-row items-center justify-between gap-2 py-2">
        <Text numberOfLines={1} className={cx('flex-1 font-body-semibold text-[15px]', done ? 'text-muted line-through' : 'text-ink')}>
          {task.title}
        </Text>
        <Text className="font-body text-caption text-muted">
          {[task.time ? formatTime(task.time) : null, task.mins !== null ? formatMins(task.mins) : null].filter(Boolean).join(' · ') || 'Anytime'}
        </Text>
      </Pressable>
    </Row>
  );
}

/** A day as one lined page. Past days fold to a line; today and the days ahead stay open. */
function DayPage({ day, items, tasks, t }: { day: string; items: PlanItem[]; tasks: Task[]; t: string }) {
  const p = useTheme();
  const systemMins = useSystemMins();
  const past = day < t;
  const isToday = day === t;
  const [open, setOpen] = useState(!past);
  const kept = items.filter((i) => i.status === 'done').length + tasks.filter((x) => x.status === 'done').length;
  const counted = items.filter((i) => i.status !== 'skipped').length + tasks.length;
  const pastNote = counted === 0 ? 'Nothing was planned.' : `${kept} of ${counted} kept`;
  const Chevron = open ? ChevronDown : ChevronRight;
  // Today and the days ahead take dropped tasks; past days don't.
  const target = past ? null : ({ kind: 'day', day } as const);
  const zoneRef = useZoneRef(target);
  const { hover, dragging } = useDropZone(target);
  return (
    <View
      ref={zoneRef}
      collapsable={false}
      className={cx('gap-1 rounded-md', dragging && !past && '-mx-2 px-2 py-1')}
      style={
        hover
          ? { backgroundColor: p.chip, borderWidth: 1.5, borderColor: p.accent }
          : dragging && !past
            ? { borderWidth: 1.5, borderColor: 'transparent' }
            : null
      }>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={fmt.full(day)}
        className="flex-row items-center gap-2 border-b-2 border-divider pb-2"
        style={past ? { opacity: 0.6 } : null}>
        <Text className="font-heading text-heading-card text-ink">{fmt.dayName(parseDay(day).getDay())}</Text>
        <Text className="font-body text-caption text-muted">{fmt.short(day)}</Text>
        {isToday ? <Pill label="Today" bg={p.accent} fg={p.onAccent} /> : null}
        <View className="flex-1" />
        <Text className="font-body-semibold text-caption text-muted">{past ? pastNote : countLabel(items, tasks, systemMins)}</Text>
        <Chevron size={18} color={p.textMuted} strokeWidth={ICON_STROKE} />
      </Pressable>
      {open ? (
        <View>
          {items.map((i) => (
            <NotepadRow key={i.plan.id} item={i} isToday={isToday} past={past} />
          ))}
          {tasks.map((x) => (
            <DraggableTask key={x.id} task={x}>
              <TaskLine task={x} canToggle={day <= t} />
            </DraggableTask>
          ))}
          {past ? (
            <Pressable
              onPress={() => router.push({ pathname: '/day/[day]', params: { day } })}
              accessibilityRole="button"
              className="min-h-[44px] justify-center">
              <Text className="font-body-semibold text-label text-accent-text">See the day</Text>
            </Pressable>
          ) : (
            <Row className="min-h-[44px] gap-5 border-b border-divider">
              <Pressable
                onPress={() => router.push({ pathname: '/plan/[day]', params: { day } })}
                accessibilityRole="button"
                accessibilityLabel={`Plan ${fmt.dayName(parseDay(day).getDay())}`}
                className="flex-row items-center gap-2 py-2">
                <Plus size={18} color={p.textMuted} strokeWidth={ICON_STROKE} />
                <Text className="font-body-semibold text-label text-muted">Plan</Text>
              </Pressable>
              <Pressable
                onPress={() => newTask(day)}
                accessibilityRole="button"
                accessibilityLabel={`New task on ${fmt.dayName(parseDay(day).getDay())}`}
                className="flex-row items-center gap-2 py-2">
                <Plus size={18} color={p.textMuted} strokeWidth={ICON_STROKE} />
                <Text className="font-body-semibold text-label text-muted">Task</Text>
              </Pressable>
            </Row>
          )}
        </View>
      ) : null}
    </View>
  );
}

/** The Plan tab: the week as a notepad, one page per day, with the way in to weekly planning. */
export default function PlanScreen() {
  const p = useTheme();
  const data = usePlanData();
  const t = useData((s) => s.day) || today();
  const thisWeek = weekStart(t);
  const [ws, setWs] = useState(thisWeek);
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(ws, i)), [ws]);
  const allTasks = useTasks();
  const byDay = useMemo(
    () =>
      days.map((day) => ({
        day,
        items: dayPlan(day, data),
        tasks: tasksOn(allTasks, day),
      })),
    [days, data, allTasks],
  );
  const later = useMemo(() => someday(allTasks), [allTasks]);
  const pastWeek = days[6] < t;
  const atEnd = diffDays(ws, thisWeek) >= WEEKS_AHEAD * 7;
  // Turning the page while a task is held over Last/Next week: never before this week, never past the end.
  const flipWeek = useCallback(
    (dir: -1 | 1) =>
      setWs((cur) => {
        const next = addDays(cur, 7 * dir);
        return next < thisWeek || diffDays(next, thisWeek) > WEEKS_AHEAD * 7 ? cur : next;
      }),
    [thisWeek],
  );
  const hasSystems = data.systems.some((s) => s.frequency !== 'asNeeded');
  const planned = byDay.some((d) => d.items.some((i) => i.kind === 'system'));
  const planWeek = () =>
    router.push({
      pathname: '/plan/week/[weekStart]',
      params: { weekStart: ws },
    });
  const label = weekLabel(ws, thisWeek);
  const view = usePlanView();

  const title = (
    <View className="gap-2">
      <Row className="justify-between">
        <Text className="font-heading text-display-lg text-ink">{view === 'month' ? 'The month' : 'Plan'}</Text>
        <View className="w-[168px]">
          <Segmented
            accessibilityLabel="Week or month"
            options={[
              { key: 'week', label: 'Week' },
              { key: 'month', label: 'Month' },
            ]}
            value={view}
            onChange={setPlanView}
          />
        </View>
      </Row>
      <Row className="justify-between">
        <Text className="flex-1 font-body text-body-sm text-muted">
          {view === 'month'
            ? 'How full each day is against your hours. Tap a day to plan it.'
            : 'Give things a day. Hold a task to drag it to another day or week.'}
        </Text>
        {view === 'week' && planned && !pastWeek ? <HeaderAction label="Replan" onPress={planWeek} /> : null}
      </Row>
    </View>
  );

  if (view === 'month') {
    return (
      <Screen header={<NavHeader />} contentContainerClassName="pt-1" bottomInset={80}>
        {title}
        <MonthView t={t} />
      </Screen>
    );
  }

  return (
    <DragToDayProvider weekStart={ws} onFlipWeek={flipWeek} canGoBack={ws > thisWeek} canGoForward={!atEnd}>
      <DragScreen header={<NavHeader />} contentContainerClassName="pt-1" bottomInset={80}>
        <View className="gap-2">
          <Row className="-mx-2 justify-between">
            <Pressable
              onPress={() => setWs(addDays(ws, -7))}
              accessibilityRole="button"
              accessibilityLabel="Previous week"
              className="h-11 w-11 items-center justify-center">
              <ChevronLeft size={22} color={p.text} strokeWidth={ICON_STROKE} />
            </Pressable>
            <Pressable
              onPress={() => setWs(thisWeek)}
              disabled={ws === thisWeek}
              accessibilityRole="button"
              accessibilityLabel={`${label}. Back to this week`}
              className="items-center">
              <Text className="font-body-bold text-[15px] leading-5 text-ink">{label}</Text>
              <Text className="font-body text-caption text-muted">{fmt.span(ws, days[6])}</Text>
            </Pressable>
            <Pressable
              onPress={() => setWs(addDays(ws, 7))}
              disabled={atEnd}
              accessibilityRole="button"
              accessibilityLabel="Next week"
              className="h-11 w-11 items-center justify-center"
              style={atEnd ? { opacity: 0.3 } : null}>
              <ChevronRight size={22} color={p.text} strokeWidth={ICON_STROKE} />
            </Pressable>
          </Row>
        </View>
        {title}

        {!planned && !pastWeek && hasSystems ? (
          <Card className="gap-3 p-[18px]">
            <Overline color={p.accentText}>{label} · not planned yet</Overline>
            <Text className="font-heading text-display-sm text-ink">Plan the week on purpose</Text>
            <Text className="font-body text-body-sm text-muted">A few minutes. Choose the days for each system, prefilled from when you usually do them.</Text>
            <Button label="Start weekly planning" onPress={planWeek} />
          </Card>
        ) : null}

        <View className="gap-5">
          {byDay.map(({ day, items, tasks }) => (
            // Keyed by day so a page's open state starts fresh when the week changes.
            <DayPage key={day} day={day} items={items} tasks={tasks} t={t} />
          ))}
        </View>

        <View className="gap-3">
          <View className="gap-1">
            <Text className="font-heading text-display-xs text-ink">Someday</Text>
            <Text className="font-body text-body-sm text-muted">Not on a day yet. Open one to give it a day.</Text>
          </View>
          {later.map((x) => (
            <DraggableTask key={x.id} task={x}>
              <TaskRow task={x} />
            </DraggableTask>
          ))}
          <Pressable onPress={() => newTask(null)} accessibilityRole="button" className="flex-row items-center gap-2 self-start py-1">
            <Plus size={18} color={p.textMuted} strokeWidth={ICON_STROKE} />
            <Text className="font-body-semibold text-label text-muted">New task</Text>
          </Pressable>
        </View>
      </DragScreen>
    </DragToDayProvider>
  );
}
