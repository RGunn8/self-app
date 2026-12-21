import { router, useLocalSearchParams } from 'expo-router';
import { Check, HeartHandshake } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { dayLoad, HOUR_CHOICES } from '@/features/planning/budget';
import { setDayHours, useDayHours, useDefaultHours, useSystemMins } from '@/features/planning/budgetStore';
import { BudgetMeter } from '@/features/planning/components/BudgetMeter';
import { TimeChoice } from '@/features/planning/components/TimeChoice';
import { dayPlan, formatTime, fromYesterday, suggestionsFor } from '@/features/planning/domain';
import { offerRemindersOnce } from '@/features/planning/reminders';
import { plansRepo } from '@/features/planning/repo';
import { usePlanData } from '@/features/planning/views';
import { cadenceLabel } from '@/features/systems/domain';
import { formatMins, leftOver, someday, tasksOn } from '@/features/tasks/domain';
import { tasksRepo } from '@/features/tasks/repo';
import { useTasks } from '@/features/tasks/store';
import { Button, Chip, Field, HeaderAction, ICON_STROKE, Input, KEYBOARD_OFFSET, Overline, Pill, Row, StepHeader } from '@/shared/components/ui';
import { addDays, fmt, today } from '@/shared/lib/dates';
import { useData } from '@/shared/store/data';
import { accentFor, useTheme } from '@/shared/theme';

function dayName(day: string) {
  const t = today();
  if (day === t) return 'today';
  if (day === addDays(t, 1)) return 'tomorrow';
  return fmt.dowShort(day).split(',')[0];
}

const joinNames = (names: string[]) => (names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

/** A picked row's circle: the identity's color, filled with a check once it's on. */
function Tick({ on, color }: { on: boolean; color: string }) {
  const p = useTheme();
  return (
    <View className="h-6 w-6 items-center justify-center rounded-full border-2" style={{ borderColor: color, backgroundColor: on ? color : 'transparent' }}>
      {on ? <Check size={14} color={p.onAccent} strokeWidth={ICON_STROKE} /> : null}
    </View>
  );
}

/**
 * Plan a day in three steps: how many hours it has, pick what matters (what's left from yesterday, system sessions, an
 * intention, tasks from your list), then look the day over before it starts.
 */
export default function PlanDaySheet() {
  const { day } = useLocalSearchParams<{ day: string }>();
  const p = useTheme();
  const insets = useSafeAreaInsets();
  const data = usePlanData();
  const metrics = useData((s) => s.metrics);
  const links = useData((s) => s.links);
  const systemMins = useSystemMins();
  const defaultHours = useDefaultHours();
  const savedHours = useDayHours(day);
  const [hours, setHours] = useState(savedHours);
  const dayIntention = useData((s) => s.days.find((d) => d.day === day)?.intention ?? null);
  const identities = data.identities.filter((i) => i.archivedAt === null);
  const already = useMemo(() => dayPlan(day, data).filter((i) => i.status !== 'skipped'), [day, data]);
  const suggestions = useMemo(() => suggestionsFor(day, data), [day, data]);
  // Yesterday's leftovers are only offered when planning today.
  const leftovers = useMemo(() => (day === today() ? fromYesterday(day, data) : []), [day, data]);

  const [step, setStep] = useState(0);
  // Sessions picked from the suggestions, with their times.
  const [picked, setPicked] = useState<Record<string, string | null>>({});
  const [carried, setCarried] = useState<string[]>([]);
  // Tasks pulled onto this day: from Someday, and unfinished ones from earlier days.
  const allTasks = useTasks();
  const onDay = useMemo(() => tasksOn(allTasks, day), [allTasks, day]);
  const pool = useMemo(() => [...(day === today() ? leftOver(allTasks, day) : []), ...someday(allTasks)], [allTasks, day]);
  const [pulled, setPulled] = useState<string[]>([]);
  // A new intention.
  const [title, setTitle] = useState('');
  const [identityId, setIdentityId] = useState<string | null>(identities.length === 1 ? identities[0].id : null);
  const [time, setTime] = useState<string | null>(null);
  const [metricId, setMetricId] = useState<string | null>(null);
  const [amount, setAmount] = useState('');

  const identityMetrics = useMemo(() => {
    const ids = new Set(links.filter((l) => l.identityId === identityId).map((l) => l.metricId));
    return metrics.filter((m) => ids.has(m.id));
  }, [links, metrics, identityId]);
  const metric = identityMetrics.find((m) => m.id === metricId);
  const amountValue = Number(amount);
  const intentionReady = title.trim() !== '' && identityId !== null && (!metric || (amount.trim() !== '' && Number.isFinite(amountValue) && amountValue >= 0));
  const intentionStarted = title.trim() !== '';
  const pickedIds = Object.keys(picked);
  const adding = pickedIds.length + carried.length + pulled.length + (intentionReady ? 1 : 0);

  // The day as it will stand: what's already planned plus what's picked here, timed first.
  const rows = [
    ...already.map((i) => ({ key: i.plan.id, title: i.title, time: i.time, identityIds: i.identityIds, isNew: false, done: i.status === 'done', kind: i.kind, mins: i.kind === 'system' ? systemMins(i.plan.systemId) : null })),
    ...leftovers
      .filter((i) => carried.includes(i.plan.id))
      .map((i) => ({ key: i.plan.id, title: i.title, time: i.time, identityIds: i.identityIds, isNew: true, done: false, kind: i.kind, mins: i.kind === 'system' ? systemMins(i.plan.systemId) : null })),
    ...suggestions
      .filter((s) => s.system.id in picked)
      .map((s) => ({ key: s.system.id, title: s.system.name, time: picked[s.system.id], identityIds: s.identityIds, isNew: true, done: false, kind: 'system' as const, mins: systemMins(s.system.id) })),
    ...(intentionReady ? [{ key: 'intention', title: title.trim(), time, identityIds: [identityId!], isNew: true, done: false, kind: 'intention' as const, mins: null }] : []),
    ...onDay.map((x) => ({ key: x.id, title: x.title, time: x.time, identityIds: x.identityIds, isNew: false, done: x.status === 'done', kind: 'task' as const, mins: x.mins })),
    ...pool.filter((x) => pulled.includes(x.id)).map((x) => ({ key: x.id, title: x.title, time: null, identityIds: x.identityIds, isNew: true, done: false, kind: 'task' as const, mins: x.mins })),
  ].sort((a, b) => (a.time && b.time ? (a.time < b.time ? -1 : a.time > b.time ? 1 : 0) : a.time ? -1 : b.time ? 1 : 0));
  const total = rows.length;
  // Each identity's share of the day, by how many of its plans are on it.
  const focus = identities
    .map((i) => ({ identity: i, n: rows.filter((r) => r.identityIds.includes(i.id)).length }))
    .filter((f) => f.n > 0)
    .sort((a, b) => b.n - a.n);
  const notToday = identities.filter((i) => !focus.some((f) => f.identity.id === i.id));
  const colorOf = (id: string | undefined) => (id ? accentFor(p, identities.find((i) => i.id === id)?.accent).base : p.neutral[600]);
  const load = dayLoad(rows.map((r) => ({ kind: r.kind, mins: r.mins, identityId: r.identityIds[0] ?? null, done: r.done })));

  const toggle = (systemId: string, t: string | null) =>
    setPicked((cur) => {
      const next = { ...cur };
      if (systemId in next) delete next[systemId];
      else next[systemId] = t;
      return next;
    });
  const togglePull = (id: string) => setPulled((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  const toggleCarry = (id: string) => setCarried((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  const save = () => {
    if (hours !== savedHours) setDayHours(day, hours === defaultHours ? null : hours);
    for (const id of carried) plansRepo.moveTo(id, day);
    for (const id of pulled) tasksRepo.setDay(id, day);
    for (const id of pickedIds) plansRepo.addSession(id, day, picked[id]);
    if (intentionReady) {
      plansRepo.addIntention({ day, time, identityId: identityId!, title, metricId: metric?.id ?? null, amount: metric ? amountValue : null });
    }
    router.back();
    if (rows.some((r) => r.isNew && r.time !== null)) offerRemindersOnce().catch(() => {});
  };

  const meter = (
    <View className="gap-1">
      <BudgetMeter load={load} hours={hours} />
      {load.mins > hours * 60 ? <Text className="font-body text-caption text-muted">That’s more than your {hours}h. You can still add it.</Text> : null}
    </View>
  );

  return (
    // Full screen: clear the status bar so the header's Cancel/Back stays tappable.
    <View className="flex-1 bg-bg" style={{ paddingTop: insets.top }}>
      <StepHeader
        step={step}
        count={3}
        backLabel={step === 0 ? 'Cancel' : 'Back'}
        onBack={() => (step === 0 ? router.back() : setStep(step - 1))}
        right={step < 2 ? <HeaderAction label="Say it" onPress={() => router.replace({ pathname: '/plan/voice/[day]', params: { day } })} /> : null}
      />
      <KeyboardAwareScrollView
        bottomOffset={KEYBOARD_OFFSET}
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="px-gutter pt-2 gap-5"
        contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}>
        {step === 0 ? (
          <>
            <View className="gap-1">
              <Text className="font-heading text-display-sm text-ink">How much time do you have {dayName(day)}?</Text>
              <Text className="font-body text-body-md text-muted">Count the hours you can give to plans, not your whole day. Your default is {defaultHours}h.</Text>
            </View>
            <Row className="flex-wrap">
              {(HOUR_CHOICES.includes(hours as (typeof HOUR_CHOICES)[number]) ? HOUR_CHOICES : [...HOUR_CHOICES, hours].sort((a, b) => a - b)).map((h) => (
                <Chip key={h} label={`${h}h`} selected={hours === h} onPress={() => setHours(h)} />
              ))}
            </Row>
            {load.mins > 0 ? (
              <View className="gap-1 rounded-md bg-card px-4 py-3">
                <Text className="font-body-bold text-[15px] text-ink">Already on {dayName(day)} · {formatMins(load.mins)}</Text>
                <Text numberOfLines={2} className="font-body text-caption text-muted">
                  {rows.filter((r) => r.mins).map((r) => r.title).join(' · ')}
                </Text>
              </View>
            ) : null}
            <Button label={`Continue with ${hours}h`} onPress={() => setStep(1)} />
          </>
        ) : step === 1 ? (
          <>
            <View className="gap-1">
              <Text className="font-heading text-display-sm text-ink">Pick what matters</Text>
              <Text className="font-body text-body-md text-muted">A few things for {dayName(day)}. Leave room for the day to happen.</Text>
            </View>

            {leftovers.length ? (
              <View className="gap-2">
                <Overline>From yesterday</Overline>
                {leftovers.map((i) => {
                  const on = carried.includes(i.plan.id);
                  return (
                    <Pressable
                      key={i.plan.id}
                      onPress={() => toggleCarry(i.plan.id)}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: on }}
                      className="flex-row items-center gap-3 rounded-md bg-card px-4 py-3">
                      <Tick on={on} color={colorOf(i.identityIds[0])} />
                      <View className="flex-1">
                        <Text className="font-body-bold text-[15px] text-ink">{i.title}</Text>
                        <Text className="font-body text-caption text-muted">Didn’t happen{i.time ? ` · was ${formatTime(i.time)}` : ''}</Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            {suggestions.length ? (
              <View className="gap-2">
                <Overline>Systems</Overline>
                {suggestions.map((s) => {
                  const on = s.system.id in picked;
                  return (
                    <View key={s.system.id} className="gap-3 rounded-md bg-card px-4 py-3">
                      <Pressable onPress={() => toggle(s.system.id, s.time)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} className="flex-row items-center gap-3">
                        <Tick on={on} color={colorOf(s.identityIds[0])} />
                        <View className="flex-1">
                          <Text className="font-body-bold text-[15px] text-ink">{s.system.name}</Text>
                          <Text className="font-body text-caption text-muted">
                            {cadenceLabel(s.system.frequency, s.system.timesPerWeek)}
                            {s.remaining !== null ? ` · ${s.remaining} left this week` : ''}
                            {systemMins(s.system.id) ? ` · ${formatMins(systemMins(s.system.id)!)}` : ''}
                          </Text>
                        </View>
                      </Pressable>
                      {on ? <TimeChoice value={picked[s.system.id]} onChange={(v) => setPicked((cur) => ({ ...cur, [s.system.id]: v }))} fallback={s.time ?? '09:00'} /> : null}
                    </View>
                  );
                })}
              </View>
            ) : null}

            <View className="gap-3">
              <Overline>Add an intention</Overline>
              <Row className="gap-3">
                <HeartHandshake size={22} color={p.accentText} strokeWidth={2.25} />
                <View className="flex-1">
                  <Input value={title} onChangeText={setTitle} placeholder="Call mom after lunch, read before bed…" returnKeyType="done" />
                </View>
              </Row>
              {intentionStarted ? (
                <>
                  <Field label="For who you want to be">
                    <Row className="flex-wrap">
                      {identities.map((i) => (
                        <Chip
                          key={i.id}
                          label={i.name}
                          selected={identityId === i.id}
                          onPress={() => {
                            setIdentityId(i.id);
                            setMetricId(null);
                          }}
                        />
                      ))}
                    </Row>
                  </Field>
                  <Field label="When">
                    <TimeChoice value={time} onChange={setTime} />
                  </Field>
                  {identityMetrics.length ? (
                    <Field label="Log it when done (optional)">
                      <Row className="flex-wrap">
                        <Chip label="Don’t log" selected={metricId === null} onPress={() => setMetricId(null)} />
                        {identityMetrics.map((m) => (
                          <Chip
                            key={m.id}
                            label={m.name}
                            selected={metricId === m.id}
                            onPress={() => {
                              setMetricId(m.id);
                              setAmount(String(m.defaultAmount));
                            }}
                          />
                        ))}
                      </Row>
                      {metric ? (
                        <Row className="gap-2">
                          <View className="flex-1">
                            <Input value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="Amount" />
                          </View>
                          <Text className="font-body-semibold text-label text-muted">{metric.unit}</Text>
                        </Row>
                      ) : null}
                    </Field>
                  ) : null}
                </>
              ) : (
                <Text className="font-body text-caption text-muted">How you want to show up, as something you can do {dayName(day)}. It counts as a vote for that identity.</Text>
              )}
            </View>

            {pool.length ? (
              <View className="gap-2">
                <Overline>From your list</Overline>
                {pool.map((x) => {
                  const on = pulled.includes(x.id);
                  return (
                    <Pressable
                      key={x.id}
                      onPress={() => togglePull(x.id)}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: on }}
                      className="flex-row items-center gap-3 rounded-md bg-card px-4 py-3">
                      <Tick on={on} color={colorOf(x.identityIds[0])} />
                      <View className="flex-1">
                        <Text className="font-body-bold text-[15px] text-ink">{x.title}</Text>
                        <Text numberOfLines={1} className="font-body text-caption text-muted">
                          {[x.day ? 'Left over' : 'Someday', ...x.identityIds.map((id) => identities.find((i) => i.id === id)?.name)].filter(Boolean).join(' · ')}
                        </Text>
                      </View>
                      {x.mins !== null ? (
                        <View className="rounded-pill bg-chip px-2 py-[3px]">
                          <Text className="font-body-semibold text-caption text-muted">{formatMins(x.mins)}</Text>
                        </View>
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            {total > 0 ? meter : null}
            {focus.length ? (
              <View className="gap-2">
                <Overline>{day === today() ? 'Today you’re showing up as' : 'You’d be showing up as'}</Overline>
                <Row className="flex-wrap gap-1.5">
                  {focus.map((f) => {
                    const acc = accentFor(p, f.identity.accent);
                    return <Pill key={f.identity.id} label={`${f.identity.name} · ${f.n}`} bg={acc.tint} fg={acc.deep} />;
                  })}
                </Row>
                {notToday.length ? (
                  <Text className="font-body text-caption text-muted">
                    Not {dayName(day)}: {notToday.map((i) => i.name).join(' · ')}
                  </Text>
                ) : null}
              </View>
            ) : null}

            <Button
              label={
                adding > 0
                  ? `Review ${total} ${total === 1 ? 'thing' : 'things'}`
                  : intentionStarted && identityId === null
                    ? 'Choose who it’s for'
                    : hours !== savedHours && total > 0
                      ? 'Review the day'
                      : 'Pick something to plan'
              }
              disabled={adding === 0 && !(hours !== savedHours && total > 0)}
              onPress={() => setStep(2)}
            />
          </>
        ) : (
          <>
            <View className="gap-1">
              <Text className="font-heading text-display-sm text-ink">Your day</Text>
              {dayIntention ? (
                <Text className="font-body-semibold text-body-sm text-ink">
                  <Text className="text-muted">Intention </Text>
                  {dayIntention}
                </Text>
              ) : null}
              {focus.length ? (
                <Text className="font-body text-body-md text-muted">
                  {day === today() ? 'Today' : fmt.dowShort(day).split(',')[0]} is mostly for {joinNames(focus.slice(0, 2).map((f) => f.identity.name))}.
                </Text>
              ) : null}
            </View>
            {meter}
            <View className="gap-2">
              {rows.map((r) => (
                <Row key={r.key} className="gap-3 rounded-md bg-card px-4 py-3" style={r.done ? { opacity: 0.55 } : null}>
                  <Text className="w-[72px] font-body-semibold text-caption text-muted">{r.done ? 'Done' : r.time ? formatTime(r.time) : 'Anytime'}</Text>
                  <View className="h-2 w-2 rounded-full" style={{ backgroundColor: colorOf(r.identityIds[0]) }} />
                  <View className="flex-1">
                    <Text className="font-body-bold text-[15px] text-ink">{r.title}</Text>
                    <Text numberOfLines={1} className="font-body text-caption text-muted">
                      {r.identityIds.map((id) => identities.find((i) => i.id === id)?.name).filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                  {r.mins ? <Text className="font-body-semibold text-caption text-muted">{formatMins(r.mins)}</Text> : null}
                  {r.isNew ? <Pill label="New" bg={p.chip} fg={p.textMuted} /> : null}
                </Row>
              ))}
            </View>
            <Text className="font-body text-caption text-muted">Plans expire with the day. Anything left over can come back tomorrow.</Text>
            <Button label={day === today() ? 'Start the day' : 'Save the plan'} onPress={save} />
          </>
        )}
      </KeyboardAwareScrollView>
    </View>
  );
}
