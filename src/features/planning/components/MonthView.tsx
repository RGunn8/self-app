import { router } from 'expo-router';
import { ChevronLeft, ChevronRight, Flag, FolderOpen, Target } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useGoals } from '@/features/goals/store';
import { dayLoad } from '@/features/planning/budget';
import { budgetItems, useHoursFor, useSystemMins } from '@/features/planning/budgetStore';
import { dayPlan } from '@/features/planning/domain';
import { type Heat, heatOf, hoursLabel, monthGrid } from '@/features/planning/month';
import { usePlanData } from '@/features/planning/views';
import { useProjects } from '@/features/projects/store';
import { formatMins, tasksOn } from '@/features/tasks/domain';
import { useTasks } from '@/features/tasks/store';
import { Card, ICON_STROKE, Overline, Row } from '@/shared/components/ui';
import { addMonths, fmt, monthEnd, monthStart, WEEKDAY_INITIALS } from '@/shared/lib/dates';
import { useData } from '@/shared/store/data';
import { accentFor, type Palette, useTheme } from '@/shared/theme';

/** How far ahead the month arrows go. */
const MONTHS_AHEAD = 6;
/** The heat map's four steps, as the accent's strength. */
const STEP_OPACITY = [0, 0.18, 0.36, 0.58, 0.82];

interface Due {
  key: string;
  day: string;
  title: string;
  kind: 'project' | 'goal' | 'milestone';
  identityId: string | null;
  open: () => void;
}

const monthLabel = (key: string) => `${fmt.month(key)} ${key.slice(0, 4)}`;

/** The fill and text colors for a heat cell. Over-full days take the strong "selected" pair. */
function heatColors(p: Palette, heat: Heat) {
  if (heat === 'over') return { bg: p.selected, opacity: 1, text: p.onSelected };
  return { bg: p.accent, opacity: STEP_OPACITY[heat], text: heat >= 3 ? p.onAccent : p.text };
}

/**
 * The month as a heat map: how full each day is against its hours, with what's due.
 * Tap a day to open it.
 */
export function MonthView({ t }: { t: string }) {
  const p = useTheme();
  const data = usePlanData();
  const identities = useData((s) => s.identities);
  const allTasks = useTasks();
  const systemMins = useSystemMins();
  const hoursFor = useHoursFor();
  const projects = useProjects();
  const goals = useGoals();
  const thisMonth = monthStart(t);
  const [ms, setMs] = useState(thisMonth);
  const atEnd = ms >= addMonths(thisMonth, MONTHS_AHEAD);
  const end = monthEnd(ms);

  const weeks = useMemo(() => monthGrid(ms), [ms]);
  const days = useMemo(() => {
    const out = new Map<string, { mins: number; cap: number; heat: Heat; count: number }>();
    for (const day of weeks.flat()) {
      if (!day) continue;
      const items = dayPlan(day, data);
      const tasks = tasksOn(allTasks, day);
      const mins = dayLoad(budgetItems(items, tasks, systemMins)).mins;
      const cap = hoursFor(day) * 60;
      out.set(day, { mins, cap, heat: heatOf(mins, cap), count: items.filter((i) => i.status !== 'skipped').length + tasks.length });
    }
    return out;
  }, [weeks, data, allTasks, systemMins, hoursFor]);

  const due = useMemo(() => {
    const inMonth = (d: string | null): d is string => d !== null && d >= ms && d <= end;
    const out: Due[] = [];
    for (const x of projects) {
      if (x.doneAt === null && inMonth(x.due)) out.push({ key: `p:${x.id}`, day: x.due, title: x.name, kind: 'project', identityId: x.identityId, open: () => router.push({ pathname: '/project/[id]', params: { id: x.id } }) });
    }
    for (const g of goals) {
      if (g.doneAt !== null) continue;
      const open = () => router.push({ pathname: '/goal/[id]', params: { id: g.id } });
      if (inMonth(g.due)) out.push({ key: `g:${g.id}`, day: g.due, title: g.title, kind: 'goal', identityId: g.identityId, open });
      for (const m of g.milestones) {
        if (m.doneAt === null && inMonth(m.due)) out.push({ key: `m:${m.id}`, day: m.due, title: m.label, kind: 'milestone', identityId: g.identityId, open });
      }
    }
    return out.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
  }, [projects, goals, ms, end]);
  const dueOn = useMemo(() => {
    const m = new Map<string, Due[]>();
    for (const d of due) m.set(d.day, [...(m.get(d.day) ?? []), d]);
    return m;
  }, [due]);

  const total = [...days.values()].reduce((sum, d) => sum + d.mins, 0);
  const over = [...days.values()].filter((d) => d.heat === 'over').length;
  const summary = total === 0 ? 'Nothing with time on it yet' : `${hoursLabel(total)} planned${over ? ` · ${over} ${over === 1 ? 'day' : 'days'} over` : ''}`;
  const colorOf = (id: string | null) => accentFor(p, identities.find((i) => i.id === id)?.accent).base;
  const defaultCap = hoursFor('default');

  return (
    <View className="gap-4">
      <Row className="-mx-2 justify-between">
        <Pressable onPress={() => setMs(addMonths(ms, -1))} accessibilityRole="button" accessibilityLabel="Previous month" className="h-11 w-11 items-center justify-center">
          <ChevronLeft size={22} color={p.text} strokeWidth={ICON_STROKE} />
        </Pressable>
        <Pressable onPress={() => setMs(thisMonth)} disabled={ms === thisMonth} accessibilityRole="button" accessibilityLabel={`${monthLabel(ms)}. Back to this month`} className="items-center">
          <Text className="font-body-bold text-[15px] leading-5 text-ink">{monthLabel(ms)}</Text>
          <Text className="font-body text-caption text-muted">{summary}</Text>
        </Pressable>
        <Pressable
          onPress={() => setMs(addMonths(ms, 1))}
          disabled={atEnd}
          accessibilityRole="button"
          accessibilityLabel="Next month"
          className="h-11 w-11 items-center justify-center"
          style={atEnd ? { opacity: 0.3 } : null}>
          <ChevronRight size={22} color={p.text} strokeWidth={ICON_STROKE} />
        </Pressable>
      </Row>

      <Card className="gap-3 p-3">
        <Row className="gap-1">
          {WEEKDAY_INITIALS.map((d, i) => (
            <Text key={i} className="flex-1 text-center font-body-semibold text-caption text-muted">
              {d}
            </Text>
          ))}
        </Row>
        <View className="gap-1">
          {weeks.map((week, w) => (
            <Row key={w} className="gap-1">
              {week.map((day, i) => {
                if (!day) return <View key={i} className="h-[52px] flex-1" />;
                const d = days.get(day)!;
                const dues = dueOn.get(day) ?? [];
                const isToday = day === t;
                const past = day < t;
                const heat = heatColors(p, d.heat);
                const n = Number(day.slice(8));
                const label = [
                  fmt.dowShort(day),
                  d.mins ? `${formatMins(d.mins)} of ${d.cap / 60}h` : d.count ? `${d.count} planned, no time estimates` : 'Free',
                  d.heat === 'over' ? 'over your hours' : null,
                  dues.length ? `Due: ${dues.map((x) => x.title).join(', ')}` : null,
                ]
                  .filter(Boolean)
                  .join('. ');
                return (
                  <Pressable
                    key={day}
                    onPress={() => router.push({ pathname: '/day/[day]', params: { day } })}
                    accessibilityRole="button"
                    accessibilityLabel={label}
                    className="h-[52px] flex-1 overflow-hidden rounded-md bg-chip"
                    style={past ? { opacity: 0.55 } : null}>
                    <View className="absolute inset-0" style={{ backgroundColor: heat.bg, opacity: heat.opacity }} />
                    <View className="flex-1 justify-between px-1 py-1">
                      <Row className="justify-between">
                        {isToday ? (
                          <TodayMark n={n} />
                        ) : (
                          <Text className="px-0.5 font-body-bold text-caption" style={{ color: heat.text }}>
                            {n}
                          </Text>
                        )}
                        {dues.length ? <View className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: colorOf(dues[0].identityId) }} /> : null}
                      </Row>
                      {d.mins ? (
                        <Text className="px-0.5 font-body-semibold text-[10px] leading-3" style={{ color: heat.text }}>
                          {hoursLabel(d.mins)}
                        </Text>
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </Row>
          ))}
        </View>

        <Row className="flex-wrap gap-x-3 gap-y-1.5">
          <Row className="gap-1">
            <Text className="font-body text-caption text-muted">Free</Text>
            {[1, 2, 3, 4].map((h) => (
              <View key={h} className="h-3 w-3 overflow-hidden rounded-sm bg-chip">
                <View className="absolute inset-0" style={{ backgroundColor: p.accent, opacity: STEP_OPACITY[h] }} />
              </View>
            ))}
            <Text className="font-body text-caption text-muted">Full ({defaultCap}h)</Text>
          </Row>
          <Row className="gap-1">
            <View className="h-3 w-3 rounded-sm" style={{ backgroundColor: p.selected }} />
            <Text className="font-body text-caption text-muted">Over</Text>
          </Row>
          <Row className="gap-1">
            <View className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: p.textMuted }} />
            <Text className="font-body text-caption text-muted">Due</Text>
          </Row>
          <Row className="gap-1">
            <TodayMark n={Number(t.slice(8))} />
            <Text className="font-body text-caption text-muted">Today</Text>
          </Row>
        </Row>
      </Card>

      <View className="gap-2">
        <Overline>Due this month</Overline>
        {due.length === 0 ? (
          <Text className="font-body text-body-sm text-muted">Nothing due. Projects, goals and milestones with a date show here.</Text>
        ) : (
          due.map((d) => {
            const Icon = d.kind === 'project' ? FolderOpen : d.kind === 'goal' ? Target : Flag;
            return (
              <Pressable key={d.key} onPress={d.open} accessibilityRole="button" className="flex-row items-center gap-3 rounded-md bg-card px-4 py-3">
                <Icon size={18} color={colorOf(d.identityId)} strokeWidth={ICON_STROKE} />
                <View className="flex-1">
                  <Text numberOfLines={1} className="font-body-bold text-[15px] text-ink">
                    {d.title}
                  </Text>
                  <Text className="font-body text-caption text-muted">{d.kind === 'project' ? 'Project' : d.kind === 'goal' ? 'Goal' : 'Milestone'}</Text>
                </View>
                <Text className="font-body-semibold text-caption text-muted">{fmt.dowShort(d.day)}</Text>
              </Pressable>
            );
          })
        )}
      </View>
    </View>
  );
}

/** Today's date in a small accent circle: stands out on any shade without boxing the cell. */
function TodayMark({ n }: { n: number }) {
  const p = useTheme();
  return (
    <View className="h-[18px] min-w-[18px] items-center justify-center rounded-full px-1" style={{ backgroundColor: p.accentText }}>
      <Text className="font-body-bold text-[11px] leading-[13px]" style={{ color: p.onAccent }}>
        {n}
      </Text>
    </View>
  );
}
