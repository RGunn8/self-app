import { router } from 'expo-router';
import { FolderOpen } from 'lucide-react-native';
import { Text, View } from 'react-native';

import { dueLabel, dueSoon, paceLine, projectStats } from '@/features/projects/domain';
import type { Project } from '@/features/projects/model';
import { formatMins } from '@/features/tasks/domain';
import type { Task } from '@/features/tasks/model';
import { Ticks } from '@/shared/components/charts';
import { Card, Overline, Row } from '@/shared/components/ui';
import { fmt } from '@/shared/lib/dates';
import { useData } from '@/shared/store/data';
import { accentFor, useTheme } from '@/shared/theme';

/** The colors a project takes: its identity's, or neutral ones when it serves none. */
export function useProjectAccent(project: Project) {
  const p = useTheme();
  const identity = useData((s) => s.identities.find((i) => i.id === project.identityId));
  const acc = identity ? accentFor(p, identity.accent) : { base: p.neutral[600], tint: p.chip, deep: p.textMuted };
  return { identity, acc };
}

/** A project at a glance: who it's for, its date, how far along, and the next win. `compact` drops the pace line. */
export function ProjectCard({ project, tasks, compact = false }: { project: Project; tasks: Task[]; compact?: boolean }) {
  const p = useTheme();
  const today = useData((s) => s.day);
  const { identity, acc } = useProjectAccent(project);
  const stats = projectStats(project, tasks);
  const finished = project.doneAt !== null;
  const soon = !finished && dueSoon(project.due, today);
  return (
    <Card onPress={() => router.push({ pathname: '/project/[id]', params: { id: project.id } })} className={finished ? 'gap-2.5 opacity-60' : 'gap-2.5'}>
      <Row className="items-start gap-2.5">
        <View className="h-9 w-9 items-center justify-center rounded-full" style={{ backgroundColor: acc.tint }}>
          <FolderOpen size={17} color={acc.deep} strokeWidth={2.25} />
        </View>
        <View className="flex-1 gap-0.5">
          <Text className="font-heading text-heading-card text-ink">{project.name}</Text>
          <Text className="font-body text-caption text-muted">{identity?.name ?? 'Project'}</Text>
        </View>
        <View className="rounded-pill px-2.5 py-1" style={{ backgroundColor: soon ? p.accents.runner.tint : p.chip }}>
          <Text className="font-body-bold text-[12px] leading-4" style={{ color: soon ? p.accents.runner.deep : p.textMuted }}>
            {finished ? 'Finished' : dueLabel(project.due)}
          </Text>
        </View>
      </Row>
      <Ticks total={stats.total} done={stats.done} color={acc.base} track={acc.tint} label={`${stats.done} of ${stats.total} wins done`} />
      <Row className="justify-between">
        <Text className="font-body-semibold text-label text-ink">
          {stats.done} of {stats.total} {stats.total === 1 ? 'win' : 'wins'}
        </Text>
        <Text className="font-body-semibold text-label text-muted">{stats.leftMins ? `${formatMins(stats.leftMins)} left` : stats.open.length ? `${stats.open.length} open` : ''}</Text>
      </Row>
      {stats.next && !finished ? (
        <Row className="gap-2 border-t border-divider pt-2.5">
          <Overline color={p.accentText}>Next</Overline>
          <Text numberOfLines={1} className="flex-1 font-body text-body-sm text-ink">
            {stats.next.title}
          </Text>
          <Text className="font-body text-caption text-muted">{stats.next.day ? (stats.next.day === today ? 'Today' : fmt.short(stats.next.day)) : 'Someday'}</Text>
        </Row>
      ) : null}
      {compact ? null : <Text className="font-body text-caption text-muted">{paceLine(project, stats, today)}</Text>}
    </Card>
  );
}
