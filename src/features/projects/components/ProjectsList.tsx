import { router } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { ProjectCard } from '@/features/projects/components/ProjectCard';
import { dueSoon, inOrder } from '@/features/projects/domain';
import { useProjects } from '@/features/projects/store';
import { useTasks } from '@/features/tasks/store';
import { Chip, ICON_STROKE, Row } from '@/shared/components/ui';
import { useData } from '@/shared/store/data';
import { useTheme } from '@/shared/theme';

type Filter = 'open' | 'soon' | 'done';
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'open', label: 'Open' },
  { key: 'soon', label: 'Due soon' },
  { key: 'done', label: 'Finished' },
];

export const newProject = (identityId?: string) => router.push({ pathname: '/project-form', params: identityId ? { identityId } : {} });

/** Every project, soonest date first: the Projects view in Areas. */
export function ProjectsList() {
  const p = useTheme();
  const today = useData((s) => s.day);
  const projects = useProjects();
  const tasks = useTasks();
  const [filter, setFilter] = useState<Filter>('open');
  const open = projects.filter((x) => x.doneAt === null);
  const soon = open.filter((x) => dueSoon(x.due, today));
  const shown = useMemo(
    () => inOrder(filter === 'open' ? projects.filter((x) => x.doneAt === null) : filter === 'done' ? projects.filter((x) => x.doneAt !== null) : projects.filter((x) => x.doneAt === null && dueSoon(x.due, today))),
    [projects, filter, today],
  );
  const summary = projects.length === 0 ? 'Something with a finish line, reached in wins.' : `${open.length} open${soon.length ? ` · ${soon.length} due soon` : ''}`;

  return (
    <View className="gap-3">
      <Row className="justify-between gap-3">
        <Text className="flex-1 font-body text-body-sm text-muted">{summary}</Text>
        <Pressable onPress={() => newProject()} accessibilityRole="button" className="h-9 flex-row items-center gap-1.5 rounded-pill bg-accent px-3.5 active:bg-accent-pressed">
          <Plus size={15} color={p.onAccent} strokeWidth={ICON_STROKE} />
          <Text className="font-body-bold text-[13px] leading-4 text-on-accent">New project</Text>
        </Pressable>
      </Row>
      {projects.length ? (
        <Row className="flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <Chip key={f.key} label={f.label} selected={filter === f.key} onPress={() => setFilter(f.key)} />
          ))}
        </Row>
      ) : null}
      {projects.length && shown.length === 0 ? <Text className="py-4 font-body text-body-sm text-muted">No projects here yet.</Text> : null}
      {shown.map((x) => (
        <ProjectCard key={x.id} project={x} tasks={tasks} />
      ))}
    </View>
  );
}
