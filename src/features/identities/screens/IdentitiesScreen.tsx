import { router } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, SectionList, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BalanceList } from '@/features/balance/components/BalanceList';
import { GoalsList } from '@/features/goals/components/GoalsList';
import { TrackersList } from '@/features/metrics/components/TrackersList';
import { createIdentity } from '@/features/identities/actions';
import { DemoBanner } from '@/features/account/components/DemoBanner';
import { IdentityCard } from '@/features/identities/components/IdentityCard';
import { PRIORITIES, useIdentityViews } from '@/features/identities/views';
import { ProjectsList } from '@/features/projects/components/ProjectsList';
import { formatAmount } from '@/features/metrics/domain';
import { Button, Card, EmptyState, HeaderAction, ICON_STROKE, ListRow, Overline, Row, Segmented } from '@/shared/components/ui';
import { fmt } from '@/shared/lib/dates';
import { useData } from '@/shared/store/data';
import { space, useTheme } from '@/shared/theme';

type View_ = 'identities' | 'trackers' | 'goals' | 'projects' | 'balance';
const VIEWS: { key: View_; label: string }[] = [
  { key: 'identities', label: 'Identities' },
  { key: 'trackers', label: 'Trackers' },
  { key: 'goals', label: 'Goals' },
  { key: 'projects', label: 'Projects' },
  { key: 'balance', label: 'Balance' },
];

/** Areas: who you're becoming, as a list of identities, the trackers you log, the goals and projects under way, or side by side as a balance. */
export default function IdentitiesTab() {
  const p = useTheme();
  const insets = useSafeAreaInsets();
  const views = useIdentityViews();
  const [mode, setMode] = useState<View_>('identities');
  const entries = useData((s) => s.entries);
  const metrics = useData((s) => s.metrics);

  const sections = useMemo(
    () =>
      PRIORITIES.map((pr) => ({ key: pr.key, title: pr.label, data: views.filter((v) => v.identity.priority === pr.key) })).filter(
        (s) => s.data.length > 0,
      ),
    [views],
  );

  const recent = useMemo(() => {
    const byId = new Map(metrics.map((m) => [m.id, m]));
    return entries
      .slice(0, 3)
      .map((e) => ({ e, m: byId.get(e.metricId) }))
      .filter((x) => x.m);
  }, [entries, metrics]);

  const header = (
    <View className="gap-3 pb-2">
      <DemoBanner />
      <View className="gap-1">
        <Text className="font-body text-body-sm text-muted">Who you’re becoming</Text>
        <Row className="justify-between gap-3">
          <Text className="flex-1 font-heading text-display-md text-ink">{views.length ? 'How are you living lately?' : 'Who do you want to become?'}</Text>
          {views.length ? (
            <Pressable
              onPress={createIdentity}
              accessibilityRole="button"
              accessibilityLabel="New identity"
              className="h-10 w-10 items-center justify-center rounded-full bg-chip active:bg-neutral-300">
              <Plus size={20} color={p.text} strokeWidth={ICON_STROKE} />
            </Pressable>
          ) : null}
        </Row>
      </View>
      {views.length ? <Segmented options={VIEWS} value={mode} onChange={setMode} accessibilityLabel="Show" /> : null}
      {views.length && mode === 'trackers' ? (
        <View className="pt-2">
          <TrackersList />
        </View>
      ) : null}
      {views.length && mode === 'goals' ? (
        <View className="pt-2">
          <GoalsList />
        </View>
      ) : null}
      {views.length && mode === 'projects' ? (
        <View className="pt-2">
          <ProjectsList />
        </View>
      ) : null}
      {views.length && mode === 'balance' ? (
        <View className="pt-2">
          <BalanceList />
        </View>
      ) : null}
    </View>
  );

  return (
    <View className="flex-1 bg-bg" style={{ paddingTop: insets.top + space.md }}>
      <SectionList
        sections={mode === 'identities' ? sections : []}
        keyExtractor={(v) => v.identity.id}
        stickySectionHeadersEnabled={false}
        contentContainerClassName="px-gutter pb-[120px] gap-3"
        ListHeaderComponent={header}
        renderSectionHeader={({ section }) => (
          <View className="pt-4">
            <Overline>{section.title}</Overline>
          </View>
        )}
        renderItem={({ item }) => <IdentityCard view={item} />}
        ListEmptyComponent={
          views.length ? undefined : (
          <EmptyState
            title="Start with one identity"
            body="You’ll decide what it means and what to track. For example: a runner, a present parent, a writer."
            action={<Button label="Create your first identity" onPress={createIdentity} className="self-stretch" />}
          />
          )
        }
        ListFooterComponent={
          views.length && mode === 'identities' ? (
            <View className="gap-3 pt-6">
              {recent.length ? (
                <>
                  <Row className="justify-between">
                    <Overline>Recently logged</Overline>
                    <HeaderAction label="See all" onPress={() => router.push('/history')} />
                  </Row>
                  <Card className="p-1 gap-0">
                    {recent.map(({ e, m }) => (
                      <ListRow
                        key={e.id}
                        title={m!.name}
                        sub={`${e.source === 'manual' ? 'Logged' : 'Apple Health'} · ${fmt.time(e.loggedAt)}`}
                        onPress={() => router.push(`/entry/${e.id}`)}
                        right={
                          <Text className="text-label text-ink font-body-bold">
                            {formatAmount(e.value, m!.unit)}
                          </Text>
                        }
                      />
                    ))}
                  </Card>
                </>
              ) : null}
              <Button kind="dashed" label="+ New identity" onPress={createIdentity} />
            </View>
          ) : undefined
        }
      />
    </View>
  );
}
