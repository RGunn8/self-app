import { router, useLocalSearchParams } from 'expo-router';
import { Check, Moon } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';

import { GoalList } from '@/features/days/components/GoalList';
import { StepSlider } from '@/features/days/components/StepSlider';
import { formatSteps } from '@/features/days/domain';
import { daysRepo } from '@/features/days/repo';
import { useDayEvidence, useDayRecord, useIdentitySteps, useSuggestedSteps } from '@/features/days/views';
import { letGo, moveToTomorrow } from '@/features/planning/actions';
import { dayPlan, formatTime } from '@/features/planning/domain';
import { usePlanData } from '@/features/planning/views';
import { moveTask, removeTask } from '@/features/tasks/actions';
import { formatMins, tasksOn } from '@/features/tasks/domain';
import { useTasks } from '@/features/tasks/store';
import { Avatar, Button, Card, Chip, Field, Input, KeyboardBar, Overline, Pill, Row, Screen, StepHeader } from '@/shared/components/ui';
import { cx } from '@/shared/lib/cx';
import { addDays, fmt, parseDay, today } from '@/shared/lib/dates';
import { useData } from '@/shared/store/data';
import { accentFor, useTheme } from '@/shared/theme';

type Step = 'look' | 'loops' | 'feel' | 'tomorrow' | 'done';

/**
 * Closing a day, one step at a time: look at what you did, decide on what's still open, rate how
 * far you got, set up tomorrow. Nothing is saved until the last step before "Shutdown complete".
 */
export default function ReviewDaySheet() {
  const { day } = useLocalSearchParams<{ day: string }>();
  const p = useTheme();
  const record = useDayRecord(day);
  const evidence = useDayEvidence(day);
  const suggested = useSuggestedSteps(day);
  const saved = useIdentitySteps(day);
  const identities = useData((s) => s.identities);
  const planning = useData((s) => s.settings.planningEnabled);
  const planData = usePlanData();
  const live = identities.filter((i) => i.archivedAt === null);
  const isToday = day === today();
  const tomorrow = addDays(day, 1);
  const tomorrowRecord = useDayRecord(tomorrow);

  const plans = useMemo(() => dayPlan(day, planData), [day, planData]);
  const kept = plans.filter((i) => i.status === 'done');
  const open = plans.filter((i) => i.status === 'planned');
  const allTasks = useTasks();
  const tasks = useMemo(() => tasksOn(allTasks, day), [allTasks, day]);
  const doneTasks = tasks.filter((x) => x.status === 'done');
  const openTasks = tasks.filter((x) => x.status === 'open');
  // Open loops and tomorrow only make sense while closing today; an earlier day goes straight to the rating.
  const steps: Step[] = ['look', ...(planning && isToday ? (['loops'] as const) : []), 'feel', ...(isToday ? (['tomorrow'] as const) : []), 'done'];
  const [at, setAt] = useState(0);
  const step = steps[at];

  const [rating, setRating] = useState(record?.steps ?? suggested);
  // Start the breakdown from the last review, else from the day's focus and whoever got a vote.
  const [perIdentity, setPerIdentity] = useState<Map<string, number>>(() => {
    if (saved.length) return new Map(saved.map((r) => [r.identityId, r.steps]));
    const moved = new Set(evidence.wins.map((w) => w.identityId));
    if (record?.focusIdentityId) moved.add(record.focusIdentityId);
    return new Map(live.filter((i) => moved.has(i.id)).map((i) => [i.id, record?.steps ?? suggested]));
  });
  const [reflection, setReflection] = useState(record?.reflection ?? '');
  const [nextIntention, setNextIntention] = useState(tomorrowRecord?.intention ?? '');
  const focus = identities.find((i) => i.id === record?.focusIdentityId);
  const accentOf = (id: string | undefined) => accentFor(p, identities.find((i) => i.id === id)?.accent);
  const name = isToday ? 'today' : fmt.dayName(parseDay(day).getDay());

  // Votes by identity: kept plans and logged wins, most first.
  const votes = live
    .map((i) => ({
      identity: i,
      n: kept.filter((k) => k.identityIds.includes(i.id)).length + doneTasks.filter((x) => x.identityIds.includes(i.id)).length + evidence.wins.filter((w) => w.identityId === i.id).length,
    }))
    .filter((v) => v.n > 0)
    .sort((a, b) => b.n - a.n);
  const winCount = kept.length + doneTasks.length + evidence.wins.length;
  const tomorrowFirst = useMemo(() => dayPlan(tomorrow, planData).filter((i) => i.status === 'planned')[0], [tomorrow, planData]);

  const toggle = (id: string) =>
    setPerIdentity((m) => {
      const next = new Map(m);
      if (next.has(id)) next.delete(id);
      else next.set(id, rating);
      return next;
    });
  const setFor = (id: string, n: number) => setPerIdentity((m) => new Map(m).set(id, n));

  const save = () => {
    const breakdown = live.filter((i) => perIdentity.has(i.id)).map((i) => ({ identityId: i.id, steps: perIdentity.get(i.id)! }));
    daysRepo.review(day, rating, reflection, breakdown);
    if (isToday && nextIntention.trim() !== (tomorrowRecord?.intention ?? '')) {
      daysRepo.start(tomorrow, nextIntention, tomorrowRecord?.focusIdentityId ?? null);
    }
  };
  const next = () => {
    // The step before "done" is the last one with anything to save.
    if (steps[at + 1] === 'done') save();
    setAt(at + 1);
  };
  const back = () => (at === 0 || step === 'done' ? router.back() : setAt(at - 1));

  return (
    <View className="flex-1">
      <Screen
        modal
        contentContainerClassName="pt-2"
        header={
          <StepHeader
            step={at}
            count={steps.length}
            backLabel={at === 0 || step === 'done' ? 'Close' : 'Back'}
            onBack={back}
            right={<Text className="pr-2 font-body-semibold text-caption text-muted">{fmt.dowShort(day)}</Text>}
          />
        }>
        {step === 'look' ? (
          <>
            <View className="gap-1">
              <Text className="font-heading text-display-sm text-ink">Look at what you did</Text>
              <Text className="font-body text-body-md text-muted">
                {winCount > 0
                  ? `${winCount} ${winCount === 1 ? 'win' : 'wins'} ${name}${evidence.planned ? ` · ${evidence.kept} of ${evidence.planned} plans kept` : ''}.`
                  : 'Before you rate it, see what actually happened.'}
              </Text>
            </View>

            {votes.length ? (
              <Row className="flex-wrap gap-1.5">
                {votes.map((v) => {
                  const acc = accentFor(p, v.identity.accent);
                  return <Pill key={v.identity.id} label={`+${v.n} ${v.identity.name}`} bg={acc.tint} fg={acc.deep} />;
                })}
              </Row>
            ) : null}

            {record?.intention ? (
              <Card tint={focus ? accentFor(p, focus.accent).tint : undefined}>
                <Overline>You set out to</Overline>
                <Row className="gap-3">
                  {focus ? <Avatar marker={focus.marker} tint={p.card} size={32} /> : null}
                  <Text className="flex-1 font-heading text-heading-card text-ink">{record.intention}</Text>
                </Row>
              </Card>
            ) : null}

            {winCount > 0 ? (
              <View className="gap-2">
                <Overline>{isToday ? 'Today’s wins' : 'That day’s wins'}</Overline>
                {kept.map((k) => (
                  <Row key={k.plan.id} className="gap-3 rounded-md bg-card px-4 py-3">
                    <View className="h-6 w-6 items-center justify-center rounded-full" style={{ backgroundColor: accentOf(k.identityIds[0]).base }}>
                      <Check size={14} color={p.onAccent} strokeWidth={3} />
                    </View>
                    <View className="flex-1">
                      <Text className="font-body-bold text-[15px] text-ink">{k.title}</Text>
                      <Text numberOfLines={1} className="font-body text-caption text-muted">
                        {k.identityIds.map((id) => identities.find((i) => i.id === id)?.name).filter(Boolean).join(' · ')}
                      </Text>
                    </View>
                  </Row>
                ))}
                {doneTasks.map((x) => (
                  <Row key={x.id} className="gap-3 rounded-md bg-card px-4 py-3">
                    <View className="h-6 w-6 items-center justify-center rounded-full" style={{ backgroundColor: x.identityIds[0] ? accentOf(x.identityIds[0]).base : p.neutral[600] }}>
                      <Check size={14} color={p.onAccent} strokeWidth={3} />
                    </View>
                    <View className="flex-1">
                      <Text className="font-body-bold text-[15px] text-ink">{x.title}</Text>
                      <Text numberOfLines={1} className="font-body text-caption text-muted">
                        {['Task', ...x.identityIds.map((id) => identities.find((i) => i.id === id)?.name)].filter(Boolean).join(' · ')}
                      </Text>
                    </View>
                  </Row>
                ))}
                {evidence.wins.map((w, i) => (
                  <Row key={i} className="gap-2.5 px-1">
                    <View className="h-2 w-2 rounded-full" style={{ backgroundColor: accentOf(w.identityId).base }} />
                    <Text className={cx('flex-1 text-body-sm text-ink', w.kind === 'daily' ? 'font-body' : 'font-body-semibold')}>{w.text}</Text>
                  </Row>
                ))}
              </View>
            ) : (
              <Card>
                <Text className="font-body text-body-sm text-muted">Nothing logged {name}. Rest counts too, and some wins don’t show up in numbers. You decide.</Text>
              </Card>
            )}

            {record?.goals.length ? (
              <View className="gap-3">
                <Overline>Your trackers</Overline>
                <GoalList goals={record.goals} />
                <Text className="font-body text-caption text-muted">
                  {record.allMet ? 'Every target hit. That’s a big step.' : 'Targets shape where the rating starts. You set it.'}
                </Text>
              </View>
            ) : null}
          </>
        ) : null}

        {step === 'loops' ? (
          <>
            <View className="gap-1">
              <Text className="font-heading text-display-sm text-ink">Close the open loops</Text>
              <Text className="font-body text-body-md text-muted">Decide once so it doesn’t follow you to bed.</Text>
            </View>
            {open.map((c) => (
              <View key={c.plan.id} className="gap-2.5 rounded-md bg-card px-4 py-3.5">
                <Text className="font-body-bold text-[15px] text-ink">
                  {c.title}
                  {c.time ? <Text className="font-body-semibold text-muted"> · {formatTime(c.time)}</Text> : null}
                </Text>
                <Row className="flex-wrap gap-1.5">
                  <Chip label="Tomorrow" onPress={() => moveToTomorrow(c)} />
                  <Chip label="Let go" onPress={() => letGo(c)} />
                </Row>
              </View>
            ))}
            {openTasks.map((c) => (
              <View key={c.id} className="gap-2.5 rounded-md bg-card px-4 py-3.5">
                <Text className="font-body-bold text-[15px] text-ink">
                  {c.title}
                  {c.mins !== null ? <Text className="font-body-semibold text-muted"> · {formatMins(c.mins)}</Text> : null}
                </Text>
                <Row className="flex-wrap gap-1.5">
                  <Chip label="Tomorrow" onPress={() => moveTask(c, tomorrow)} />
                  <Chip label="Someday" onPress={() => moveTask(c, null)} />
                  <Chip label="Let go" onPress={() => removeTask(c)} />
                </Row>
              </View>
            ))}
            {open.length + openTasks.length === 0 ? (
              <Card>
                <Text className="font-body text-body-sm text-muted">Nothing left open. That’s a clean finish.</Text>
              </Card>
            ) : (
              <Text className="font-body text-caption text-muted">Anything you leave is offered again tomorrow morning.</Text>
            )}
          </>
        ) : null}

        {step === 'feel' ? (
          <>
            <View className="gap-1">
              <Text className="font-heading text-display-sm text-ink">How far did you get {name}?</Text>
              <Text className="font-body text-body-md text-muted">No wrong answers. Every step counts, and so does rest.</Text>
            </View>
            <View className="gap-3">
              <StepSlider value={rating} onChange={setRating} label={`Steps forward ${name}`} />
              {record?.steps === null || record?.steps === undefined ? (
                <Text className="font-body text-caption text-muted">Started from what you logged. Move it to how it felt.</Text>
              ) : null}
            </View>

            {live.length ? (
              <View className="gap-3">
                <Overline>Which identities moved? (optional)</Overline>
                <Row className="flex-wrap">
                  {live.map((i) => (
                    <Chip key={i.id} label={i.name} selected={perIdentity.has(i.id)} onPress={() => toggle(i.id)} />
                  ))}
                </Row>
                {live
                  .filter((i) => perIdentity.has(i.id))
                  .map((i) => (
                    <View key={i.id} className="gap-1 rounded-md bg-card px-4 pb-1 pt-3">
                      <Row className="justify-between">
                        <Text className="font-body-bold text-label text-ink">{i.name}</Text>
                        <Text className="font-body-semibold text-label text-muted">{formatSteps(perIdentity.get(i.id)!)}</Text>
                      </Row>
                      <StepSlider compact value={perIdentity.get(i.id)!} onChange={(n) => setFor(i.id, n)} color={accentFor(p, i.accent).base} label={`Steps forward as ${i.name}`} />
                    </View>
                  ))}
              </View>
            ) : null}

            <Field label="One thing that helped you move (optional)">
              <Input value={reflection} onChangeText={setReflection} multiline maxLength={280} placeholder="A line for future you" />
            </Field>
          </>
        ) : null}

        {step === 'tomorrow' ? (
          <>
            <View className="gap-1">
              <Text className="font-heading text-display-sm text-ink">Set up tomorrow</Text>
              <Text className="font-body text-body-md text-muted">Choosing tonight makes it easier to start.</Text>
            </View>
            <Field label="Intention for tomorrow (optional)">
              <Input value={nextIntention} onChangeText={setNextIntention} maxLength={140} placeholder="What would be a step forward?" returnKeyType="done" />
            </Field>
            {planning && tomorrowFirst ? (
              <View className="gap-2">
                <Overline>First win</Overline>
                <Row className="gap-3 rounded-md bg-card px-4 py-3">
                  <View className="h-2 w-2 rounded-full" style={{ backgroundColor: accentOf(tomorrowFirst.identityIds[0]).base }} />
                  <View className="flex-1">
                    <Text className="font-body-bold text-[15px] text-ink">{tomorrowFirst.title}</Text>
                    <Text className="font-body text-caption text-muted">{tomorrowFirst.time ? formatTime(tomorrowFirst.time) : 'Anytime'}</Text>
                  </View>
                </Row>
              </View>
            ) : planning ? (
              <Text className="font-body text-caption text-muted">Nothing is planned for tomorrow yet. You can plan it from the Plan tab, or leave it open.</Text>
            ) : null}
          </>
        ) : null}

        {step === 'done' ? (
          <View className="items-center gap-3 py-8">
            <View className="h-16 w-16 items-center justify-center rounded-full" style={{ backgroundColor: p.chip }}>
              <Moon size={28} color={p.accentText} strokeWidth={2.25} />
            </View>
            <Text className="text-center font-heading text-display-sm text-ink">{isToday ? 'Shutdown complete.' : 'Day closed.'}</Text>
            <Text className="text-center font-body text-body-md text-muted">
              {rating === 0 ? 'Rest day noted. Tomorrow’s a fresh start.' : `${formatSteps(rating)} forward. That counts.`}
            </Text>
            {isToday && nextIntention.trim() ? <Text className="text-center font-body-semibold text-body-sm text-ink">Tomorrow: {nextIntention.trim()}</Text> : null}
          </View>
        ) : null}

        <Button label={step === 'done' ? 'Done' : steps[at + 1] === 'done' ? (isToday ? 'Finish shutdown' : 'Save') : 'Continue'} onPress={step === 'done' ? () => router.back() : next} />
      </Screen>
      <KeyboardBar />
    </View>
  );
}
