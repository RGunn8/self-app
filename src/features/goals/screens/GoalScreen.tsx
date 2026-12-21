import DateTimePicker from '@react-native-community/datetimepicker';
import { router, useLocalSearchParams } from 'expo-router';
import { CalendarDays, Check, Pencil, Plus, Ruler, X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { statusColors, useGoalAccent } from '@/features/goals/components/GoalCard';
import { currentValue, evenPace, formatNumber, measureLabel, milestoneWhen, progress, progressLabel, STATUS_LABEL, statusOf } from '@/features/goals/domain';
import type { Goal } from '@/features/goals/model';
import { goalsRepo } from '@/features/goals/repo';
import { useGoals } from '@/features/goals/store';
import { dueIn } from '@/features/projects/domain';
import { TaskRow } from '@/features/tasks/components/TaskRow';
import { useTasks } from '@/features/tasks/store';
import { PaceBar } from '@/shared/components/charts';
import { toast } from '@/shared/components/toast';
import { Button, Card, HeaderAction, ICON_STROKE, Input, KeyboardBar, NavHeader, Overline, Row, Screen } from '@/shared/components/ui';
import { cx } from '@/shared/lib/cx';
import { addDays, dayKey, fmt, parseDay } from '@/shared/lib/dates';
import { useData } from '@/shared/store/data';
import { useTheme } from '@/shared/theme';

const CHECKINS_SHOWN = 5;

function Page({ goal }: { goal: Goal }) {
  const p = useTheme();
  const today = useData((s) => s.day);
  const { identity, acc } = useGoalAccent(goal);
  const tasks = useTasks().filter((t) => t.goalId === goal.id);
  const openTasks = tasks.filter((t) => t.status === 'open');
  const doneTasks = tasks.filter((t) => t.status === 'done');
  const status = statusOf(goal, today);
  const sc = statusColors(p, status);
  const ratio = progress(goal);
  const pace = goal.doneAt === null ? evenPace(goal, today) : null;
  const reached = goal.doneAt !== null;
  const [logging, setLogging] = useState(false);
  const [value, setValue] = useState('');
  const [milestone, setMilestone] = useState('');
  const checkIns = [...goal.checkIns].sort((a, b) => (a.day < b.day ? 1 : -1));
  const parsed = Number(value.replace(',', '.'));
  const canLog = value.trim() !== '' && Number.isFinite(parsed);

  const log = () => {
    if (!canLog) return;
    goalsRepo.checkIn(goal.id, today, parsed);
    setLogging(false);
    setValue('');
    toast(`Logged: ${formatNumber(parsed)}${goal.unit ? ` ${goal.unit}` : ''}`);
  };
  const addMilestone = () => {
    goalsRepo.addMilestone(goal.id, milestone);
    setMilestone('');
  };
  const setDone = (done: boolean) => {
    goalsRepo.setDone(goal.id, done);
    if (done) toast(`Reached: ${goal.title}`, { label: 'Undo', onPress: () => goalsRepo.setDone(goal.id, false) });
  };

  return (
    <View className="flex-1">
      <Screen
        header={
          <NavHeader
            right={
              <Pressable
                onPress={() => router.push({ pathname: '/goal-form', params: { goalId: goal.id } })}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={`Edit ${goal.title}`}
                className="p-2">
                <Pencil size={20} color={p.text} strokeWidth={ICON_STROKE} />
              </Pressable>
            }
          />
        }
        contentContainerClassName="gap-5">
        <View className="gap-2">
          <Overline color={acc.deep}>Goal{identity ? ` · ${identity.name}` : ''}</Overline>
          <Text className="font-heading text-display-lg text-ink">{goal.title}</Text>
          <Text className="font-body-semibold text-label text-muted">{goal.due ? `By ${fmt.long(goal.due)} · ${dueIn(goal.due, today)}` : 'No date'}</Text>
          {goal.why ? <Text className="font-body text-body-md text-muted">“{goal.why}”</Text> : null}
        </View>

        <Card className="gap-3">
          <Row className="gap-2">
            <Ruler size={15} color={p.textMuted} strokeWidth={ICON_STROKE} />
            <Text className="flex-1 font-body-semibold text-label text-muted">{measureLabel(goal)}</Text>
            <View className="rounded-pill px-2.5 py-1" style={{ backgroundColor: sc.bg }}>
              <Text className="font-body-bold text-[12px] leading-4" style={{ color: sc.fg }}>
                {STATUS_LABEL[status]}
              </Text>
            </View>
          </Row>
          <Text className="font-body-bold text-metric-lg text-ink">{progressLabel(goal)}</Text>
          <PaceBar ratio={ratio} pace={pace} color={acc.base} track={acc.tint} mark={p.text} thickness={10} label={`${Math.round(ratio * 100)}% of the way`} />
          <Text className="font-body text-caption text-muted">
            {Math.round(ratio * 100)}% of the way
            {pace !== null ? `. An even pace would be at ${Math.round(pace * 100)}% today (the thin mark).` : '.'}
          </Text>
          {goal.measure === 'number' && !reached ? (
            logging ? (
              <Row className="gap-2">
                <View className="flex-1">
                  <Input value={value} onChangeText={setValue} keyboardType="decimal-pad" autoFocus placeholder={`Where it stands now${goal.unit ? ` (${goal.unit})` : ''}`} accessibilityLabel="Current value" />
                </View>
                <Pressable onPress={log} disabled={!canLog} accessibilityRole="button" className={cx('h-[50px] items-center justify-center rounded-pill bg-accent px-5', !canLog && 'opacity-45')}>
                  <Text className="font-heading text-heading-button text-on-accent">Log</Text>
                </Pressable>
              </Row>
            ) : (
              <Button
                kind="secondary"
                label="Log progress"
                onPress={() => {
                  setValue(String(currentValue(goal)));
                  setLogging(true);
                }}
              />
            )
          ) : null}
        </Card>

        <View className="gap-2">
          <Row className="justify-between">
            <Overline>Milestones</Overline>
            {goal.milestones.length ? (
              <Text className="font-body-semibold text-caption text-muted">
                {goal.milestones.filter((m) => m.doneAt !== null).length} of {goal.milestones.length}
              </Text>
            ) : null}
          </Row>
          {goal.milestones.map((m) => {
            const done = m.doneAt !== null;
            const when = milestoneWhen(m, today);
            return (
              <View key={m.id} className="gap-2 rounded-md bg-card px-4 py-3">
                <Row className="gap-3">
                  <Pressable
                    onPress={() => goalsRepo.toggleMilestone(goal.id, m.id)}
                    hitSlop={8}
                    accessibilityRole="checkbox"
                    accessibilityLabel={m.label}
                    accessibilityState={{ checked: done }}
                    className="h-7 w-7 items-center justify-center rounded-full border-2"
                    style={{ borderColor: acc.base, backgroundColor: done ? acc.base : 'transparent' }}>
                    {done ? <Check size={16} color={p.onAccent} strokeWidth={ICON_STROKE} /> : null}
                  </Pressable>
                  <View className="flex-1">
                    <Text className={cx('font-body-bold text-[15px]', done ? 'text-muted line-through' : 'text-ink')}>{m.label}</Text>
                    {when ? <Text className="font-body text-caption text-muted">{when}</Text> : null}
                  </View>
                  <Pressable onPress={() => goalsRepo.removeMilestone(goal.id, m.id)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Remove ${m.label}`}>
                    <X size={16} color={p.textMuted} strokeWidth={ICON_STROKE} />
                  </Pressable>
                </Row>
                {done ? null : m.due ? (
                  <Row className="justify-between pl-10">
                    <DateTimePicker
                      value={parseDay(m.due)}
                      mode="date"
                      display="compact"
                      onChange={(_, d) => d && goalsRepo.setMilestoneDue(goal.id, m.id, dayKey(d))}
                      accentColor={p.accent}
                      themeVariant={p.scheme}
                    />
                    <HeaderAction label="No date" onPress={() => goalsRepo.setMilestoneDue(goal.id, m.id, null)} />
                  </Row>
                ) : (
                  <Pressable
                    // Starts a week out, or on the goal's own date when that comes sooner.
                    onPress={() => goalsRepo.setMilestoneDue(goal.id, m.id, goal.due && goal.due >= today && goal.due < addDays(today, 7) ? goal.due : addDays(today, 7))}
                    accessibilityRole="button"
                    accessibilityLabel={`Add a date to ${m.label}`}
                    className="ml-10 flex-row items-center gap-1.5 self-start py-1">
                    <CalendarDays size={15} color={p.accentText} strokeWidth={ICON_STROKE} />
                    <Text className="font-body-semibold text-label text-accent-text">Add a date</Text>
                  </Pressable>
                )}
              </View>
            );
          })}
          {!reached ? (
            <View className="flex-row items-center gap-2 rounded-pill border-[1.5px] border-dashed border-field-border bg-card py-1 pl-4 pr-1">
              <Plus size={18} color={p.textMuted} strokeWidth={ICON_STROKE} />
              <TextInput
                value={milestone}
                onChangeText={setMilestone}
                onSubmitEditing={addMilestone}
                submitBehavior="submit"
                returnKeyType="done"
                placeholder={goal.measure === 'milestones' ? 'Add a milestone' : 'Add a milestone along the way'}
                placeholderTextColor={p.neutral[500]}
                accessibilityLabel="New milestone"
                className="h-10 flex-1 py-0 font-body-semibold text-[15px] text-ink"
              />
              <Pressable onPress={addMilestone} disabled={!milestone.trim()} accessibilityRole="button" className="h-10 items-center justify-center rounded-pill bg-chip px-4" style={{ opacity: milestone.trim() ? 1 : 0.5 }}>
                <Text className="font-body-bold text-[14px] leading-[18px] text-accent-text">Add</Text>
              </Pressable>
            </View>
          ) : null}
          {goal.measure === 'milestones' && goal.milestones.length === 0 ? (
            <Text className="font-body text-caption text-muted">No number to track. Progress is how many milestones you’ve reached, so add the first one.</Text>
          ) : null}
        </View>

        <View className="gap-2">
          <Overline>Wins toward it</Overline>
          {openTasks.map((t) => (
            <TaskRow key={t.id} task={t} />
          ))}
          {openTasks.length === 0 ? <Text className="font-body text-body-sm text-muted">Nothing open. Add a task that moves it.</Text> : null}
          {!reached ? (
            <Pressable
              onPress={() => router.push({ pathname: '/task/[id]', params: { id: 'new', goalId: goal.id } })}
              accessibilityRole="button"
              className="flex-row items-center gap-2 self-start py-1">
              <Plus size={18} color={p.textMuted} strokeWidth={ICON_STROKE} />
              <Text className="font-body-semibold text-label text-muted">New task</Text>
            </Pressable>
          ) : null}
          {doneTasks.map((t) => (
            <TaskRow key={t.id} task={t} />
          ))}
        </View>

        {checkIns.length ? (
          <View className="gap-2">
            <Overline>Recent check-ins</Overline>
            <Card className="gap-2.5">
              {checkIns.slice(0, CHECKINS_SHOWN).map((c) => (
                <Row key={c.day} className="justify-between">
                  <Text className="font-body text-body-sm text-muted">{c.day === today ? 'Today' : fmt.dowShort(c.day)}</Text>
                  <Row className="gap-3">
                    <Text className="font-body-bold text-body-sm text-ink">
                      {formatNumber(c.value)}
                      {goal.unit ? ` ${goal.unit}` : ''}
                    </Text>
                    <Pressable onPress={() => goalsRepo.removeCheckIn(goal.id, c.day)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Remove the check-in from ${fmt.dowShort(c.day)}`}>
                      <X size={14} color={p.textMuted} strokeWidth={ICON_STROKE} />
                    </Pressable>
                  </Row>
                </Row>
              ))}
            </Card>
          </View>
        ) : null}

        {reached ? (
          <Button kind="secondary" label="Reopen goal" onPress={() => setDone(false)} />
        ) : (
          <Button kind={ratio >= 1 ? 'primary' : 'ghost'} label="Mark goal reached" onPress={() => setDone(true)} />
        )}
      </Screen>
      <KeyboardBar />
    </View>
  );
}

/** One goal: how it's measured, where it stands against an even pace, its milestones and the wins toward it. */
export default function GoalScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const goal = useGoals().find((g) => g.id === id);
  if (!goal) {
    return (
      <Screen header={<NavHeader />}>
        <Text className="font-body text-body-md text-muted">This goal no longer exists.</Text>
      </Screen>
    );
  }
  return <Page goal={goal} />;
}
