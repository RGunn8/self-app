import { router, useLocalSearchParams } from 'expo-router';
import { Check } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useDefaultHours, useSystemMins } from '@/features/planning/budgetStore';
import { TimeChoice } from '@/features/planning/components/TimeChoice';
import { formatTime, planItem, suggestWeek, usualTime } from '@/features/planning/domain';
import { offerRemindersOnce } from '@/features/planning/reminders';
import { plansRepo } from '@/features/planning/repo';
import { usePlanData } from '@/features/planning/views';
import { cadenceLabel } from '@/features/systems/domain';
import { formatMins, tasksOn } from '@/features/tasks/domain';
import { useTasks } from '@/features/tasks/store';
import { Button, Card, ICON_STROKE, Overline, Row, Screen, StepHeader } from '@/shared/components/ui';
import { addDays, diffDays, fmt, parseDay, today, WEEKDAY_INITIALS, weekStart as mondayOf } from '@/shared/lib/dates';
import { accentFor, useTheme } from '@/shared/theme';

interface Draft {
  days: number[];
  time: string | null;
}

/**
 * Weekly planning in two steps: give each system's sessions a day (prefilled from when you usually
 * do them), then look the week over. Past days and sessions already done are left as they are.
 */
export default function PlanWeekScreen() {
  const params = useLocalSearchParams<{ weekStart: string }>();
  const p = useTheme();
  const data = usePlanData();
  const ws = mondayOf(/^\d{4}-\d{2}-\d{2}$/.test(params.weekStart) ? params.weekStart : today());
  const t = today();
  const hours = useDefaultHours();
  const systemMins = useSystemMins();
  const allTasks = useTasks();
  const cap = hours * 60;
  const [step, setStep] = useState(0);
  const days = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  const systems = data.systems.filter((s) => s.frequency !== 'asNeeded' && data.systemIdentities.some((l) => l.systemId === s.id));
  const isDone = (systemId: string, day: string) => data.completions.some((c) => c.systemId === systemId && c.date === day);

  // Start from what's already planned this week; otherwise from the usual days.
  const [drafts, setDrafts] = useState<Record<string, Draft>>(() => {
    const suggested = suggestWeek(systems, data.completions, ws);
    const out: Record<string, Draft> = {};
    for (const s of systems) {
      const planned = data.plans.filter((x) => x.kind === 'system' && x.systemId === s.id && x.status !== 'skipped' && x.day >= ws && x.day <= days[6]);
      const doneDays = days.map((d, i) => (isDone(s.id, d) ? i : -1)).filter((i) => i >= 0);
      const plannedDays = planned.map((x) => days.indexOf(x.day)).filter((i) => i >= 0);
      const chosen = planned.length || doneDays.length ? [...new Set([...plannedDays, ...doneDays])] : (suggested.get(s.id) ?? []);
      out[s.id] = { days: chosen.sort((a, b) => a - b), time: planned.find((x) => x.time)?.time ?? usualTime(data.plans, s.id) };
    }
    return out;
  });

  const toggleDay = (systemId: string, i: number) =>
    setDrafts((cur) => {
      const d = cur[systemId];
      const next = d.days.includes(i) ? d.days.filter((x) => x !== i) : [...d.days, i].sort((a, b) => a - b);
      return { ...cur, [systemId]: { ...d, days: next } };
    });

  const save = () => {
    plansRepo.planWeek(
      ws,
      t,
      systems.map((s) => ({ systemId: s.id, days: drafts[s.id].days, time: drafts[s.id].time })),
      isDone,
    );
    router.back();
    if (systems.some((s) => drafts[s.id].time !== null && drafts[s.id].days.length)) offerRemindersOnce().catch(() => {});
  };

  const off = Math.round(diffDays(ws, mondayOf(t)) / 7);
  const label = off === 0 ? 'This week' : off === 1 ? 'Next week' : `Week of ${fmt.short(ws)}`;
  const targetOf = (sys: (typeof systems)[number]) => (sys.frequency === 'daily' ? 7 : sys.timesPerWeek);
  // What each day holds: the sessions placed here, plus the intentions and tasks already on that day.
  const week = days.map((day, i) => {
    const sessions = systems
      .filter((sys) => (drafts[sys.id]?.days.includes(i) ?? false) || isDone(sys.id, day))
      .map((sys) => ({ key: sys.id, title: sys.name, time: drafts[sys.id]?.time ?? null, mins: systemMins(sys.id) }));
    const intentions = data.plans
      .filter((x) => x.kind === 'intention' && x.day === day && x.status !== 'skipped')
      .map((x) => planItem(x, data))
      .filter((x) => x !== null)
      .map((x) => ({ key: x.plan.id, title: x.title, time: x.time, mins: null as number | null }));
    const tasks = tasksOn(allTasks, day).map((x) => ({ key: x.id, title: x.title, time: x.time, mins: x.mins }));
    const items = [...sessions, ...intentions, ...tasks];
    return { day, i, items, mins: items.reduce((sum, x) => sum + (x.mins ?? 0), 0) };
  });
  const most = Math.max(cap, ...week.map((d) => d.mins));
  const short = systems.filter((sys) => (drafts[sys.id]?.days.length ?? 0) < targetOf(sys));

  return (
    <Screen modal header={<StepHeader step={step} count={2} backLabel={step === 0 ? 'Cancel' : 'Back'} onBack={() => (step === 0 ? router.back() : setStep(0))} />}>
      {step === 0 ? (
        <>
          <View className="gap-2">
            <Text className="font-body text-body-sm text-muted">
              {label} · {fmt.span(ws, days[6])}
            </Text>
            <Text className="font-heading text-display-lg text-ink">Give each a day</Text>
            <Text className="font-body text-body-md text-muted">Watch the bars and leave room for life. You can still change any day later.</Text>
          </View>

          {systems.length ? (
            <View className="gap-2">
              <Row className="items-end justify-between" accessible accessibilityLabel={week.map((d) => `${fmt.dayName(parseDay(d.day).getDay())} ${formatMins(d.mins)}`).join(', ')}>
                {week.map((d) => {
                  return (
                    <View key={d.day} className="flex-1 items-center gap-1" style={d.day < t ? { opacity: 0.4 } : null}>
                      <View className="h-12 w-3 justify-end overflow-hidden rounded-pill bg-chip">
                        <View className="w-full rounded-pill" style={{ height: `${(d.mins / most) * 100}%`, backgroundColor: d.mins > cap ? p.accentText : p.accent }} />
                      </View>
                      <Text className={d.day === t ? 'font-body-bold text-caption text-ink' : 'font-body-semibold text-caption text-muted'}>{WEEKDAY_INITIALS[d.i]}</Text>
                      <Text className="font-body-semibold text-[11px] leading-[14px] text-muted">{d.mins ? formatMins(d.mins) : '–'}</Text>
                    </View>
                  );
                })}
              </Row>
              <Text className="font-body text-caption text-muted">Tasks already on a day are counted · a day holds {hours}h</Text>
            </View>
          ) : null}

          {systems.length === 0 ? (
            <Card>
              <Text className="font-body text-body-md text-muted">Systems you do daily or a few times a week show up here. Add one from an identity.</Text>
            </Card>
          ) : (
            systems.map((sys) => {
              const d = drafts[sys.id] ?? { days: [], time: null };
              const served = data.identities.filter((i) => i.archivedAt === null && data.systemIdentities.some((l) => l.systemId === sys.id && l.identityId === i.id));
              const acc = accentFor(p, served[0]?.accent);
              return (
                <Card key={sys.id}>
                  <Row className="justify-between">
                    <View className="flex-1">
                      <Text className="font-heading text-heading-card text-ink">{sys.name}</Text>
                      <Text className="font-body text-caption text-muted">
                        {cadenceLabel(sys.frequency, sys.timesPerWeek)}
                        {systemMins(sys.id) ? ` · ${formatMins(systemMins(sys.id)!)}` : ''}
                        {served.length ? ` · ${served.map((i) => i.name).join(' · ')}` : ''}
                      </Text>
                    </View>
                    <Text className="font-body-semibold text-label text-muted">
                      {d.days.length} of {targetOf(sys)}
                    </Text>
                  </Row>
                  <Row className="justify-between">
                    {days.map((day, i) => {
                      const done = isDone(sys.id, day);
                      const past = day < t;
                      const on = done || d.days.includes(i);
                      return (
                        <Pressable
                          key={day}
                          disabled={done || past}
                          onPress={() => toggleDay(sys.id, i)}
                          accessibilityRole="checkbox"
                          accessibilityLabel={fmt.dowShort(day)}
                          accessibilityState={{ checked: on, disabled: done || past }}
                          className="items-center gap-1">
                          <View className="h-9 w-9 items-center justify-center rounded-full" style={{ backgroundColor: on ? acc.base : p.chip, opacity: past && !done ? 0.4 : 1 }}>
                            {done ? (
                              <Check size={16} color={p.onAccent} strokeWidth={ICON_STROKE} />
                            ) : (
                              <Text className="font-body-bold text-[13px]" style={{ color: on ? p.onAccent : p.textMuted }}>
                                {WEEKDAY_INITIALS[i]}
                              </Text>
                            )}
                          </View>
                        </Pressable>
                      );
                    })}
                  </Row>
                  <TimeChoice value={d.time} onChange={(time) => setDrafts((cur) => ({ ...cur, [sys.id]: { ...d, time } }))} />
                </Card>
              );
            })
          )}
          <Button label="Review the week" onPress={() => setStep(1)} />
        </>
      ) : (
        <>
          <View className="gap-2">
            <Text className="font-body text-body-sm text-muted">{fmt.span(ws, days[6])}</Text>
            <Text className="font-heading text-display-lg text-ink">{label}, on purpose</Text>
          </View>
          <View className="gap-4">
            {week.map((d) => (
              <View key={d.day} className="gap-1.5" style={d.day < t ? { opacity: 0.5 } : null}>
                <Row className="justify-between border-b-2 border-divider pb-1.5">
                  <Row>
                    <Text className="font-heading text-[17px] leading-[21px] text-ink">{fmt.dayName(parseDay(d.day).getDay())}</Text>
                    <Text className="font-body text-caption text-muted">{fmt.short(d.day)}</Text>
                  </Row>
                  <Text className="font-body-semibold text-caption" style={{ color: d.mins > cap ? p.accentText : p.textMuted }}>
                    {d.items.length ? (d.mins ? `${formatMins(d.mins)} of ${hours}h` : `${d.items.length} planned`) : 'Open'}
                  </Text>
                </Row>
                {d.items.length ? (
                  d.items.map((x) => (
                    <Row key={x.key} className="justify-between">
                      <Text numberOfLines={1} className="flex-1 font-body-semibold text-body-sm text-ink">
                        {x.title}
                      </Text>
                      <Text className="font-body text-caption text-muted">{x.time ? formatTime(x.time) : 'Anytime'}</Text>
                    </Row>
                  ))
                ) : (
                  <Text className="font-body text-body-sm text-muted">Nothing placed. Room for the day to happen.</Text>
                )}
              </View>
            ))}
          </View>
          {short.length ? (
            <View className="gap-1">
              <Overline>Not fully placed</Overline>
              <Text className="font-body text-body-sm text-muted">
                {short.map((sys) => `${sys.name} ${drafts[sys.id]?.days.length ?? 0} of ${targetOf(sys)}`).join(' · ')}. That’s fine; you can add days later.
              </Text>
            </View>
          ) : null}
          <Button label="Save week" onPress={save} />
        </>
      )}
    </Screen>
  );
}
