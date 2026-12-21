import { router, useLocalSearchParams } from 'expo-router';
import { Lock } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';

import { ProTeaser } from '@/features/billing/components/ProTeaser';
import { usePro } from '@/features/billing/views';
import { GoalList } from '@/features/days/components/GoalList';
import { defaultTarget, LOW_STEPS, MAX_GOALS, slowStretch, smallWin, trackersLocked } from '@/features/days/domain';
import { daysRepo } from '@/features/days/repo';
import { useDayRecord, useResolvedDays } from '@/features/days/views';
import type { Metric } from '@/features/metrics/model';
import { dayPlan, formatTime } from '@/features/planning/domain';
import { usePlanData } from '@/features/planning/views';
import { toast } from '@/shared/components/toast';
import { Button, Card, Chip, Field, ICON_STROKE, Input, KeyboardBar, Row, Screen, Stepper } from '@/shared/components/ui';
import { addDays, clockTime, fmt, today } from '@/shared/lib/dates';
import { useData } from '@/shared/store/data';
import { accentFor, useTheme } from '@/shared/theme';

/** Morning: decide what would be a step forward, in your own words, with trackers as targets, or both. */
export default function StartDaySheet() {
  // easy: opened from "A small step counts", so the small target starts selected.
  const { day, easy } = useLocalSearchParams<{ day: string; easy?: string }>();
  const p = useTheme();
  const record = useDayRecord(day);
  const allIdentities = useData((s) => s.identities);
  const metrics = useData((s) => s.metrics);
  const links = useData((s) => s.links);
  const identities = useMemo(() => allIdentities.filter((i) => i.archivedAt === null), [allIdentities]);
  const planData = usePlanData();
  const planned = useMemo(() => dayPlan(day, planData).filter((i) => i.status === 'planned'), [day, planData]);

  // Trackers of active identities, most important first, each once.
  const trackers = useMemo(() => {
    const active = new Set(identities.map((i) => i.id));
    const byId = new Map(metrics.map((m) => [m.id, m]));
    const seen = new Set<string>();
    const out: Metric[] = [];
    for (const l of links) {
      const m = byId.get(l.metricId);
      if (!active.has(l.identityId) || !m || seen.has(m.id)) continue;
      seen.add(m.id);
      out.push(m);
    }
    return out;
  }, [identities, metrics, links]);

  const lockTime = useData((s) => s.settings.planLockTime ?? null);
  const locked = trackersLocked(day, today(), clockTime(), lockTime);
  // Targets are Self Pro; without it, trackers already set stay but can't change.
  const pro = usePro();
  const fixed = locked || !pro;
  const days = useResolvedDays();
  const small = useMemo(() => smallWin(trackers, days, day), [trackers, days, day]);
  // After a slow day or a slow stretch, offer an easy target to rebuild momentum.
  const yesterday = days.find((d) => d.day === addDays(day, -1));
  const offerSmall = !!small && (easy === '1' || (yesterday?.steps != null && yesterday.steps <= LOW_STEPS) || slowStretch(days, addDays(day, -1)));

  const [intention, setIntention] = useState(record?.intention ?? '');
  const [focus, setFocus] = useState<string | null>(record?.focusIdentityId ?? null);
  // Targets stay text while editing (the stepper can be typed into); parsed on save.
  const [goals, setGoals] = useState<{ metricId: string; target: string }[]>(() => {
    if (record?.goals.length) return record.goals.map((g) => ({ metricId: g.metric.id, target: String(g.goal.target) }));
    return easy === '1' && small && pro ? [{ metricId: small.metric.id, target: String(small.target) }] : [];
  });
  const isToday = day === today();
  const canStart = goals.length > 0 || intention.trim().length > 0;

  const toggle = (m: Metric) =>
    setGoals((gs) => (gs.some((g) => g.metricId === m.id) ? gs.filter((g) => g.metricId !== m.id) : gs.length < MAX_GOALS ? [...gs, { metricId: m.id, target: String(defaultTarget(m)) }] : gs));
  const setTarget = (metricId: string, target: string) => setGoals((gs) => gs.map((g) => (g.metricId === metricId ? { ...g, target } : g)));

  const save = () => {
    const parsed = goals.map((g) => {
      const m = metrics.find((x) => x.id === g.metricId);
      const n = Number(g.target);
      return { metricId: g.metricId, target: Number.isFinite(n) && n >= 0 ? n : m ? defaultTarget(m) : 1 };
    });
    // Locked (or Pro-only) trackers are left exactly as they were.
    daysRepo.start(day, intention, focus, fixed ? undefined : parsed);
    if (!record?.intention && !record?.goals.length) toast(isToday ? 'One step at a time' : 'Intention set');
    router.back();
  };

  return (
    <View className="flex-1">
      <Screen modal contentContainerClassName="pt-6">
        <View className="gap-2">
          <Text className="font-body text-body-sm text-muted">{isToday ? `Today, ${fmt.short(day)}` : fmt.dowShort(day)}</Text>
          <Text className="font-heading text-display-sm text-ink">What would be a step forward {isToday ? 'today' : 'this day'}?</Text>
          <Text className="font-body text-body-md text-muted">
            Say it in your own words, or pick up to {MAX_GOALS} trackers as targets. Tonight you rate how far you got; hitting your targets gives it a head start.
          </Text>
        </View>

        {fixed && record?.goals.length ? (
          <Field label="Targets from your trackers">
            <GoalList goals={record.goals} />
            <Row className="gap-1.5">
              <Lock size={13} color={p.textMuted} strokeWidth={ICON_STROKE} />
              <Text className="font-body text-caption text-muted">
                {locked
                  ? `Locked at ${lockTime ? formatTime(lockTime) : 'the start of the day'} so the target can’t move. Your note can still change.`
                  : 'Changing targets is part of Self Pro. Your note can still change.'}
              </Text>
            </Row>
          </Field>
        ) : !pro && trackers.length ? (
          <ProTeaser feature="trackers" title="Targets from your trackers" body="Pick the trackers that would make today a step forward, and watch them fill in as you log." />
        ) : locked ? (
          <Text className="font-body text-caption text-muted">
            Targets can be picked until {lockTime ? formatTime(lockTime) : 'the day starts'}. You can still say it in your own words and rate it tonight.
          </Text>
        ) : trackers.length ? (
          <Field label="Targets from your trackers">
            {offerSmall && small && goals.length === 0 ? (
              <Card className="gap-2" tint={p.chip}>
                <Text className="font-body-semibold text-body-sm text-ink">Start small</Text>
                <Text className="font-body text-caption text-muted">
                  An easy target rebuilds momentum. {small.metric.name}, {small.target} {small.metric.unit}.
                </Text>
                <Button kind="secondary" label={`Aim for ${small.metric.name}`} onPress={() => setGoals([{ metricId: small.metric.id, target: String(small.target) }])} />
              </Card>
            ) : null}
            <Row className="flex-wrap">
              {trackers.map((m) => (
                <Chip key={m.id} label={m.name} selected={goals.some((g) => g.metricId === m.id)} onPress={() => toggle(m)} />
              ))}
            </Row>
            {goals.length ? (
              <View className="gap-3 pt-2">
                {goals.map((g) => {
                  const m = trackers.find((t) => t.id === g.metricId) ?? metrics.find((t) => t.id === g.metricId);
                  if (!m) return null;
                  return (
                    <View key={g.metricId} className="gap-1.5">
                      <Text className="font-body-semibold text-label text-ink">
                        {m.name} {m.direction === 'atMost' ? 'at most' : 'at least'}
                      </Text>
                      <Stepper value={g.target} onChange={(v) => setTarget(g.metricId, v)} step={m.step} unit={m.unit} />
                    </View>
                  );
                })}
              </View>
            ) : null}
          </Field>
        ) : null}

        <Field label={goals.length ? 'A note for the day (optional)' : 'In your own words'}>
          <Input
            value={intention}
            onChangeText={setIntention}
            placeholder={goals.length ? 'Why today matters' : 'Run before work, and be home for dinner'}
            multiline
            maxLength={140}
            accessibilityLabel="Today’s intention"
          />
        </Field>

        {planned.length && !goals.length ? (
          <Field label="From your plan">
            <Row className="flex-wrap">
              {planned.length > 1 ? <Chip label={`Keep all ${planned.length} plans`} onPress={() => setIntention(`Keep all ${planned.length} plans`)} /> : null}
              {planned.slice(0, 3).map((i) => (
                <Chip key={i.plan.id} label={i.title} onPress={() => setIntention(i.title)} />
              ))}
            </Row>
          </Field>
        ) : null}

        {identities.length ? (
          <Field label="Who is today for? (optional)">
            <Row className="flex-wrap">
              {identities.map((i) => {
                const acc = accentFor(p, i.accent);
                return (
                  <Chip
                    key={i.id}
                    label={`${i.marker} ${i.name}`}
                    selected={focus === i.id}
                    tint={acc.tint}
                    fg={acc.deep}
                    onPress={() => setFocus(focus === i.id ? null : i.id)}
                  />
                );
              })}
            </Row>
          </Field>
        ) : null}

        <Button label={record?.intention || record?.goals.length ? 'Save' : 'Start the day'} disabled={!canStart} onPress={save} />
      </Screen>
      <KeyboardBar />
    </View>
  );
}
