import { router, useLocalSearchParams } from 'expo-router';
import { Link as LinkIcon, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

import { TimeChoice } from '@/features/planning/components/TimeChoice';
import { useGoals } from '@/features/goals/store';
import { useProjects } from '@/features/projects/store';
import { removeTask } from '@/features/tasks/actions';
import { dayChoices, ESTIMATES, formatMins } from '@/features/tasks/domain';
import { tasksRepo } from '@/features/tasks/repo';
import { useTasks } from '@/features/tasks/store';
import { Chip, Field, HeaderAction, ICON_STROKE, Input, KEYBOARD_OFFSET, KeyboardBar, Row } from '@/shared/components/ui';
import { addDays, fmt } from '@/shared/lib/dates';
import { useData } from '@/shared/store/data';
import { useTheme } from '@/shared/theme';

const isDay = (s: string | undefined): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);
const withScheme = (url: string) => (/^[a-z][a-z0-9+.-]*:/i.test(url) ? url : `https://${url}`);

/** Make a task or change one: what it is, how long it takes, which day, when, and who it's for. */
export default function TaskSheet() {
  const { id, day: dayParam, projectId: projectParam, goalId: goalParam } = useLocalSearchParams<{ id: string; day?: string; projectId?: string; goalId?: string }>();
  const p = useTheme();
  const today = useData((s) => s.day);
  const all = useData((s) => s.identities);
  const identities = all.filter((i) => i.archivedAt === null);
  const task = useTasks().find((t) => t.id === id);
  const isNew = id === 'new';

  const [title, setTitle] = useState(task?.title ?? '');
  const [mins, setMins] = useState<number | null>(task?.mins ?? null);
  const [day, setDay] = useState<string | null>(task ? task.day : isDay(dayParam) ? dayParam : null);
  const [time, setTime] = useState<string | null>(task?.time ?? null);
  const [identityIds, setIdentityIds] = useState<string[]>(task?.identityIds ?? []);
  const [link, setLink] = useState(task?.link ?? '');
  const projects = useProjects().filter((x) => x.doneAt === null || x.id === task?.projectId);
  const [projectId, setProjectId] = useState<string | null>(task ? task.projectId : (projectParam ?? null));
  const goals = useGoals().filter((g) => g.doneAt === null || g.id === task?.goalId);
  const [goalId, setGoalId] = useState<string | null>(task ? task.goalId : (goalParam ?? null));
  if (!task && !isNew) return null;

  // The next few days, plus the task's own day when it sits outside them.
  const near = dayChoices(today);
  const days = day && !near.includes(day) ? [day, ...near].sort() : near;
  const dayLabel = (d: string) => (d === today ? 'Today' : d === addDays(today, 1) ? 'Tomorrow' : near.includes(d) ? fmt.dowShort(d).split(',')[0] : fmt.dowShort(d));
  const estimates = mins !== null && !ESTIMATES.includes(mins as (typeof ESTIMATES)[number]) ? [...ESTIMATES, mins].sort((a, b) => a - b) : ESTIMATES;
  const ready = title.trim() !== '';

  const save = () => {
    if (!ready) return;
    const input = { title, mins, day, time, identityIds, link: link.trim() || null, projectId, goalId };
    if (task) tasksRepo.update(task.id, input);
    else tasksRepo.add(input);
    router.back();
  };
  const toggleIdentity = (x: string) => setIdentityIds((cur) => (cur.includes(x) ? cur.filter((i) => i !== x) : [...cur, x]));

  return (
    <View className="flex-1">
      {/* Scrolls the focused field clear of the keyboard and its toolbar. */}
      <KeyboardAwareScrollView bottomOffset={KEYBOARD_OFFSET} keyboardShouldPersistTaps="handled" contentContainerClassName="px-gutter pt-2 gap-5 pb-16">
        <Row className="-mx-2 h-header justify-between">
          <HeaderAction label="Cancel" onPress={() => router.back()} />
          <Text className="font-body-semibold text-label text-muted">{isNew ? 'New task' : 'Task'}</Text>
          <View style={{ opacity: ready ? 1 : 0.4 }}>
            <HeaderAction label="Save" bold onPress={save} />
          </View>
        </Row>
        <Input value={title} onChangeText={setTitle} placeholder="What needs doing?" autoFocus={isNew} returnKeyType="done" accessibilityLabel="Task" />
        <Field label="How long will it take?">
          <Row className="flex-wrap">
            {estimates.map((m) => (
              <Chip key={m} label={formatMins(m)} selected={mins === m} onPress={() => setMins(mins === m ? null : m)} />
            ))}
          </Row>
        </Field>
        <Field label="Which day">
          <Row className="flex-wrap">
            {days.map((d) => (
              <Chip key={d} label={dayLabel(d)} selected={day === d} onPress={() => setDay(d)} />
            ))}
            <Chip label="Someday" selected={day === null} onPress={() => setDay(null)} />
          </Row>
        </Field>
        {day !== null ? (
          <Field label="When">
            <TimeChoice value={time} onChange={setTime} />
          </Field>
        ) : null}
        {identities.length ? (
          <Field label="For who you want to be · pick any that apply">
            <Row className="flex-wrap">
              {identities.map((i) => (
                <Chip key={i.id} label={i.name} selected={identityIds.includes(i.id)} onPress={() => toggleIdentity(i.id)} />
              ))}
            </Row>
          </Field>
        ) : null}
        {projects.length ? (
          <Field label="Part of a project">
            <Row className="flex-wrap">
              {projects.map((x) => (
                <Chip key={x.id} label={x.name} selected={projectId === x.id} onPress={() => setProjectId(projectId === x.id ? null : x.id)} />
              ))}
            </Row>
          </Field>
        ) : null}
        {goals.length ? (
          <Field label="Toward a goal">
            <Row className="flex-wrap">
              {goals.map((g) => (
                <Chip key={g.id} label={g.title} selected={goalId === g.id} onPress={() => setGoalId(goalId === g.id ? null : g.id)} />
              ))}
            </Row>
          </Field>
        ) : null}
        <Field label="Link">
          <Row className="gap-3">
            <LinkIcon size={20} color={p.textMuted} strokeWidth={ICON_STROKE} />
            <View className="flex-1">
              <Input value={link} onChangeText={setLink} placeholder="Paste a link (optional)" autoCapitalize="none" autoCorrect={false} keyboardType="url" />
            </View>
            {task?.link ? <HeaderAction label="Open" onPress={() => Linking.openURL(withScheme(task.link!)).catch(() => {})} /> : null}
          </Row>
        </Field>
        {task ? (
          <Pressable
            onPress={() => {
              removeTask(task);
              router.back();
            }}
            accessibilityRole="button"
            className="h-12 flex-row items-center justify-center gap-2 rounded-pill active:bg-chip">
            <Trash2 size={18} color={p.textMuted} strokeWidth={ICON_STROKE} />
            <Text className="font-body-bold text-[15px] leading-[18px] text-ink">Remove</Text>
          </Pressable>
        ) : null}
      </KeyboardAwareScrollView>
      <KeyboardBar />
    </View>
  );
}
