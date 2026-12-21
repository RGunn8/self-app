import { router, useLocalSearchParams } from 'expo-router';
import { Pencil } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { parseCapture } from '@/features/journal/domain';
import { formatTime } from '@/features/planning/domain';
import { useProjectAccent } from '@/features/projects/components/ProjectCard';
import { dueIn, paceLine, projectStats } from '@/features/projects/domain';
import type { Project } from '@/features/projects/model';
import { projectsRepo } from '@/features/projects/repo';
import { useProjects } from '@/features/projects/store';
import { moveTask } from '@/features/tasks/actions';
import { TaskRow } from '@/features/tasks/components/TaskRow';
import { formatMins } from '@/features/tasks/domain';
import { tasksRepo } from '@/features/tasks/repo';
import { useTasks } from '@/features/tasks/store';
import { Ticks } from '@/shared/components/charts';
import { toast } from '@/shared/components/toast';
import { Button, Card, ICON_STROKE, KeyboardBar, NavHeader, Overline, Pill, Row, Screen } from '@/shared/components/ui';
import { addDays, fmt } from '@/shared/lib/dates';
import { useData } from '@/shared/store/data';
import { useTheme } from '@/shared/theme';

const dayWord = (day: string, today: string) => (day === today ? 'Today' : day === addDays(today, 1) ? 'Tomorrow' : fmt.dowShort(day));

function Page({ project }: { project: Project }) {
  const p = useTheme();
  const today = useData((s) => s.day);
  const all = useData((s) => s.identities);
  const identities = useMemo(() => all.filter((i) => i.archivedAt === null), [all]);
  const tasks = useTasks();
  const { identity, acc } = useProjectAccent(project);
  const stats = projectStats(project, tasks);
  const finished = project.doneAt !== null;
  const [draft, setDraft] = useState('');
  const next = stats.next;

  // A typed line is always a task here; the parser only pulls the day, time and estimate out of it.
  const parsed = useMemo(() => parseCapture(draft, identities, today), [draft, identities, today]);
  const addTask = () => {
    const title = (parsed?.title ?? draft).trim();
    if (!title) return;
    tasksRepo.add({
      title,
      mins: parsed?.mins ?? null,
      day: parsed?.day ?? null,
      time: parsed?.time ?? null,
      identityIds: parsed?.identityId ? [parsed.identityId] : project.identityId ? [project.identityId] : [],
      link: null,
      projectId: project.id,
    });
    setDraft('');
  };
  const chips = parsed ? [parsed.day ? dayWord(parsed.day, today) : null, parsed.time ? formatTime(parsed.time) : null, parsed.mins !== null ? formatMins(parsed.mins) : null].filter((c): c is string => c !== null) : [];

  const setDone = (done: boolean) => {
    projectsRepo.setDone(project.id, done);
    if (done) toast(`Finished: ${project.name}`, { label: 'Undo', onPress: () => projectsRepo.setDone(project.id, false) });
  };

  return (
    <View className="flex-1">
      <Screen
        header={
          <NavHeader
            right={
              <Pressable
                onPress={() => router.push({ pathname: '/project-form', params: { projectId: project.id } })}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={`Edit ${project.name}`}
                className="p-2">
                <Pencil size={20} color={p.text} strokeWidth={ICON_STROKE} />
              </Pressable>
            }
          />
        }
        contentContainerClassName="gap-5">
        <View className="gap-2">
          <Overline color={acc.deep}>{identity?.name ?? 'Project'}</Overline>
          <Text className="font-heading text-display-lg text-ink">{project.name}</Text>
          <Text className="font-body-semibold text-label" style={{ color: project.due && !finished ? p.accentText : p.textMuted }}>
            {finished ? 'Finished' : project.due ? `Due ${fmt.short(project.due)} · ${dueIn(project.due, today)}` : 'No date'}
          </Text>
        </View>

        <Card className="gap-2.5">
          <Row className="items-baseline justify-between">
            <Text className="font-body-bold text-metric-lg text-ink">
              {stats.done} of {stats.total}
            </Text>
            <Text className="font-body-semibold text-label text-muted">{stats.leftMins ? `${formatMins(stats.leftMins)} of work left` : stats.open.length ? `${stats.open.length} open` : stats.total ? 'All done' : ''}</Text>
          </Row>
          <Ticks total={stats.total} done={stats.done} color={acc.base} track={acc.tint} label={`${stats.done} of ${stats.total} wins done`} />
          <Text className="font-body text-caption text-muted">{paceLine(project, stats, today)}</Text>
        </Card>

        {next && !finished ? (
          <Card tint={acc.tint} className="gap-2.5 p-[18px]">
            <Overline color={acc.deep}>Next win</Overline>
            <Text className="font-heading text-display-xs text-ink">{next.title}</Text>
            <Text className="font-body text-body-sm text-ink">
              {[next.day ? dayWord(next.day, today) : 'Not on a day yet', next.time ? formatTime(next.time) : null, next.mins !== null ? formatMins(next.mins) : null].filter(Boolean).join(' · ')}
            </Text>
            <Row>
              {next.day === today ? (
                <Pill label="On today" bg={p.card} fg={p.text} />
              ) : (
                <Pressable onPress={() => moveTask(next, today)} accessibilityRole="button" className="h-10 items-center justify-center rounded-pill bg-accent px-[18px] active:bg-accent-pressed">
                  <Text className="font-heading text-[15px] leading-[18px] text-on-accent">Do it today</Text>
                </Pressable>
              )}
            </Row>
          </Card>
        ) : null}

        {stats.open.length ? (
          <View className="gap-2">
            <Overline>Open</Overline>
            {stats.open.map((t) => (
              <TaskRow key={t.id} task={t} />
            ))}
          </View>
        ) : null}

        {!finished ? (
          <View className="gap-2">
            <View className="flex-row items-center gap-2 rounded-pill border-[1.5px] border-dashed border-field-border bg-card py-1 pl-[18px] pr-1">
              <TextInput
                value={draft}
                onChangeText={setDraft}
                onSubmitEditing={addTask}
                submitBehavior="submit"
                returnKeyType="done"
                placeholder="Add a win, e.g. book ryokan 30m"
                placeholderTextColor={p.neutral[500]}
                accessibilityLabel="New task for this project"
                className="h-10 flex-1 py-0 font-body-semibold text-[15px] text-ink"
              />
              <Pressable onPress={addTask} disabled={!draft.trim()} accessibilityRole="button" className="h-10 items-center justify-center rounded-pill bg-chip px-4" style={{ opacity: draft.trim() ? 1 : 0.5 }}>
                <Text className="font-body-bold text-[14px] leading-[18px] text-accent-text">Add</Text>
              </Pressable>
            </View>
            {chips.length ? (
              <Row className="flex-wrap gap-1.5 px-1">
                <Text className="font-body-semibold text-caption text-muted">Understood:</Text>
                {chips.map((c) => (
                  <Pill key={c} label={c} bg={p.chip} fg={p.text} />
                ))}
              </Row>
            ) : null}
          </View>
        ) : null}

        {stats.finished.length ? (
          <View className="gap-2">
            <Overline>Done</Overline>
            {stats.finished.map((t) => (
              <TaskRow key={t.id} task={t} />
            ))}
          </View>
        ) : null}

        {finished ? (
          <Button kind="secondary" label="Reopen project" onPress={() => setDone(false)} />
        ) : stats.total > 0 && stats.open.length === 0 ? (
          <Button label="Mark project finished" onPress={() => setDone(true)} />
        ) : (
          <Button kind="ghost" label="Mark project finished" onPress={() => setDone(true)} />
        )}
      </Screen>
      <KeyboardBar />
    </View>
  );
}

/** One project: where it stands, the next win, and every win toward it. */
export default function ProjectScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const project = useProjects().find((x) => x.id === id);
  if (!project) {
    return (
      <Screen header={<NavHeader />}>
        <Text className="font-body text-body-md text-muted">This project no longer exists.</Text>
      </Screen>
    );
  }
  return <Page project={project} />;
}
