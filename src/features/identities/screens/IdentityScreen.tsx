import { router, useLocalSearchParams } from 'expo-router';
import { Check, Ellipsis } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useShallow } from 'zustand/react/shallow';

import { restartedLabel, resumeIdentity } from '@/features/identities/actions';
import { pausedLabel, weekComparison } from '@/features/identities/components/IdentityCard';
import { PRIORITIES, useIdentityView } from '@/features/identities/views';
import { formatTime, planItem, type PlanItem } from '@/features/planning/domain';
import { usePlanData } from '@/features/planning/views';
import { useJournal } from '@/features/journal/store';
import { MetricCard } from '@/features/metrics/components/MetricCard';
import { formatAmount, formatValue, periodLabel, periodValue, windowEnding, yearlyAverages } from '@/features/metrics/domain';
import { SystemCard } from '@/features/systems/components/SystemCard';
import { useSystemViews } from '@/features/systems/views';
import { MetricTrend } from '@/features/metrics/components/MetricTrend';
import { IDENTITY_STEPS, UnlockPath } from '@/features/progress/components/UnlockPath';
import { unlockPath, votesFor, votesList, weeklyVotes } from '@/features/progress/domain';
import { logDataOf } from '@/features/progress/views';
import { WeekBars } from '@/shared/components/charts';
import { Pager } from '@/shared/components/Pager';
import { Avatar, Button, Card, Chip, EmptyState, HeaderAction, ICON_STROKE, NavHeader, Overline, Row, Screen } from '@/shared/components/ui';
import { dayKey, fmt, today } from '@/shared/lib/dates';
import { pointsOf, useData } from '@/shared/store/data';
import { accentFor, useTheme } from '@/shared/theme';

const RECENT_VOTES = 4;
const OPEN_PLANS = 5;
const JOURNAL_NOTES = 3;

export default function IdentityScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const p = useTheme();
  const insets = useSafeAreaInsets();
  const view = useIdentityView(id);
  const points = useData((s) => s.points);
  const logData = useData(useShallow(logDataOf));
  const pointsByMetric = useData((s) => s.pointsByMetric);
  const systems = useSystemViews(id);
  const planData = usePlanData();
  const journal = useJournal((x) => x.entries);
  const notes = journal.filter((n) => n.identityIds.includes(id)).slice(0, JOURNAL_NOTES);
  const planning = useData((x) => x.settings.planningEnabled);
  const [chartMetricId, setChartMetricId] = useState<string | null>(null);

  const chartMetric = view?.links.find((l) => l.metric.id === chartMetricId)?.metric ?? view?.links[0]?.metric;

  if (!view) {
    return (
      <Screen header={<NavHeader />}>
        <Text className="font-body text-body-md text-muted">This identity no longer exists.</Text>
      </Screen>
    );
  }

  const { identity, links } = view;
  const acc = accentFor(p, identity.accent);
  const priority = PRIORITIES.find((x) => x.key === identity.priority)!;
  const t = today();
  const journey = links[0] ? yearlyAverages(links[0].metric, points, t) : [];
  const allVotes = votesList(identity.id, logData, identity.restartedAt);
  const votes = votesFor(identity.id, logData, identity.restartedAt);
  const weeks = weeklyVotes(allVotes, t);
  const recent = [...allVotes].sort((x, y) => (x.day < y.day ? 1 : x.day > y.day ? -1 : 0)).slice(0, RECENT_VOTES);
  const openPlans = planData.plans
    .filter((x) => x.day >= t)
    .map((x) => planItem(x, planData))
    .filter((x): x is PlanItem => x !== null && x.status === 'planned' && x.identityIds.includes(identity.id))
    .sort((x, y) => (x.plan.day < y.plan.day ? -1 : x.plan.day > y.plan.day ? 1 : 0))
    .slice(0, OPEN_PLANS);
  const steps = unlockPath({ links, since: identity.restartedAt }, points, t);
  const path = steps.find((x) => x.key === 'insights')!.state === 'done' ? null : steps;

  const pages = [
    {
      key: 'votes',
      label: 'Votes',
      children: (
        <Card className="gap-3">
          <Row className="items-baseline gap-1.5">
            <Text className="font-body-bold text-metric-xl text-ink">{weeks[weeks.length - 1]}</Text>
            <Text className="font-body-semibold text-label text-muted">{weeks[weeks.length - 1] === 1 ? 'win this week' : 'wins this week'}</Text>
          </Row>
          <Text className="font-body-semibold text-label" style={{ color: weeks[weeks.length - 1] > weeks[weeks.length - 2] ? p.positive : p.textMuted }}>
            {weekComparison(weeks[weeks.length - 1], weeks[weeks.length - 2])}
          </Text>
          <WeekBars values={weeks} color={acc.base} track={acc.tint} height={56} label={`Wins per week, last ${weeks.length} weeks`} />
          <View className="gap-2 border-t border-divider pt-3">
            {recent.length ? (
              recent.map((r, i) => (
                <Row key={i} className="gap-2.5">
                  <View className="h-5 w-5 items-center justify-center rounded-full" style={{ backgroundColor: acc.base }}>
                    <Check size={12} color={p.onAccent} strokeWidth={3} />
                  </View>
                  <Text numberOfLines={1} className="flex-1 font-body-semibold text-body-sm text-ink">
                    {r.label}
                  </Text>
                  <Text className="font-body text-caption text-muted">{r.day === t ? 'Today' : fmt.short(r.day)}</Text>
                </Row>
              ))
            ) : (
              <Text className="font-body text-body-sm text-muted">No votes yet. Your first win is one.</Text>
            )}
          </View>
        </Card>
      ),
    },
    {
      key: 'systems',
      label: 'Systems',
      children: (
        <View className="gap-3">
          {systems.length === 0 ? <Text className="font-body text-body-sm text-muted">No systems yet.</Text> : null}
          {systems.map((s) => (
            <SystemCard key={s.system.id} view={s} accent={acc} identityId={identity.id} />
          ))}
          <Button kind="dashed" label="+ Add a system" onPress={() => router.push({ pathname: '/system-form', params: { identityId: identity.id } })} />
        </View>
      ),
    },
    {
      key: 'track',
      label: 'Track',
      children: (
        <View className="gap-3">
          {links.length ? (
            <View className="flex-row flex-wrap gap-2">
              {links.slice(0, 4).map(({ metric }) => {
                const v30 = periodValue({ ...metric, period: metric.period === 'day' ? 'day' : 'month' }, points, windowEnding(t, 30));
                const per = periodValue(metric, points, windowEnding(t, 28));
                return (
                  <View key={metric.id} className="w-[48.5%] gap-0.5 rounded-md bg-card p-4">
                    <Text numberOfLines={1} className="font-body text-caption text-muted">
                      {metric.name} · 30 days
                    </Text>
                    <Text className="font-body-bold text-metric-sm text-ink">{formatAmount(v30, metric.unit)}</Text>
                    <Text className="font-body text-caption text-muted">
                      {formatValue(per)} {periodLabel(metric)}
                    </Text>
                  </View>
                );
              })}
            </View>
          ) : null}
          {chartMetric ? (
            <Card>
              <Text className="font-heading text-heading-card text-ink">{chartMetric.name}</Text>
              <Text className="font-body text-caption text-muted">
                Goal {formatValue(chartMetric.target)} {periodLabel(chartMetric)}
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2">
                {links.map(({ metric }) => (
                  <Chip key={metric.id} label={metric.name} selected={metric.id === chartMetric.id} onPress={() => setChartMetricId(metric.id)} />
                ))}
              </ScrollView>
              <MetricTrend
                metric={chartMetric}
                entries={pointsOf({ pointsByMetric }, chartMetric.id)}
                color={acc.base}
                deep={acc.deep}
                identityId={identity.id}
                excluded={view.paused}
              />
            </Card>
          ) : null}
          {links.length === 0 ? (
            <EmptyState title="Nothing tracked yet" body={`Choose what living as ${identity.name} looks like for you.`} />
          ) : (
            links.map(({ metric }) => <MetricCard key={metric.id} metric={metric} points={points} color={acc.base} track={acc.tint} fromIdentityId={identity.id} />)
          )}
          <Button kind="dashed" label="+ Add something to track" onPress={() => router.push({ pathname: '/add-tracker', params: { identityId: identity.id } })} />
        </View>
      ),
    },
    {
      key: 'ahead',
      label: 'Ahead',
      children: (
        <View className="gap-3">
          {planning ? (
            openPlans.length ? (
              openPlans.map((i) => (
                <Pressable
                  key={i.plan.id}
                  onPress={() => router.push({ pathname: '/plan/edit/[id]', params: { id: i.plan.id } })}
                  accessibilityRole="button"
                  className="flex-row items-center gap-3 rounded-md bg-card px-4 py-3 active:bg-chip">
                  <View className="h-2 w-2 rounded-full" style={{ backgroundColor: acc.base }} />
                  <Text numberOfLines={1} className="flex-1 font-body-bold text-[15px] text-ink">
                    {i.title}
                  </Text>
                  <Text className="font-body-semibold text-caption text-muted">
                    {i.plan.day === t ? 'Today' : fmt.dowShort(i.plan.day)}
                    {i.time ? ` · ${formatTime(i.time)}` : ''}
                  </Text>
                </Pressable>
              ))
            ) : (
              <Text className="font-body text-body-sm text-muted">Nothing planned ahead.</Text>
            )
          ) : null}
          {notes.map((n) => (
            <View key={n.id} className="gap-1 rounded-md bg-card px-4 py-3">
              <Text className="font-body-semibold text-caption text-muted">
                {fmt.dowShort(dayKey(n.loggedAt))} · {fmt.time(n.loggedAt)}
              </Text>
              <Text numberOfLines={4} className="font-body text-body-sm text-ink">
                {n.body}
              </Text>
            </View>
          ))}
          {notes.length ? <HeaderAction label="Journal" onPress={() => router.navigate('/journal')} /> : null}
          {path && !view.pause ? <UnlockPath title={`Getting to know you as ${identity.name}`} steps={path} copy={IDENTITY_STEPS} accent={acc} /> : null}
          {journey.length >= 1 && links[0] ? (
            <Card onPress={() => router.push(`/identity/${identity.id}/journey`)} tint={acc.tint}>
              <Text style={{ color: acc.deep }} className="font-heading text-heading-card">
                Your {identity.name} journey
              </Text>
              <Text style={{ color: acc.deep }} className="font-body text-body-sm">
                {journey.length > 1
                  ? `${links[0].metric.name}: ${formatValue(journey[0].value)} in ${journey[0].year} → ${formatValue(journey[journey.length - 1].value)} this year`
                  : `Tracking since ${fmt.monthYear(identity.createdAt)}`}
              </Text>
            </Card>
          ) : null}
        </View>
      ),
    },
  ];

  return (
    <View className="flex-1 bg-bg" style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <NavHeader
        right={
          <Pressable
            onPress={() => router.push(`/identity/${identity.id}/actions`)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`${identity.name} options`}
            className="p-2">
            <Ellipsis size={22} color={p.text} strokeWidth={ICON_STROKE} />
          </Pressable>
        }
      />
      <View className="gap-3 px-gutter pb-2">
        <Overline color={acc.deep}>{priority.label}</Overline>
        <Row className="gap-3">
          <Avatar marker={identity.marker} tint={acc.tint} size={48} />
          <Text className="flex-1 font-heading text-display-lg text-ink">{identity.name}</Text>
        </Row>
        {votes.count || identity.restartedAt ? (
          <Text className="font-body-semibold text-label text-muted">
            {[
              votes.count ? `${votes.count} ${votes.count === 1 ? 'vote' : 'votes'} cast${votes.since && !identity.restartedAt ? ` since ${fmt.short(votes.since)}` : ''}` : null,
              restartedLabel(identity),
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        ) : null}
        {view.pause ? (
          <Card tint={acc.tint}>
            <Text style={{ color: acc.deep }} className="font-heading text-heading-card">
              {pausedLabel(view.pause)}
            </Text>
            <Button kind="secondary" label="Resume" onPress={() => resumeIdentity(identity, view.pause!)} />
          </Card>
        ) : null}
      </View>
      <Pager pages={pages} bottomInset={72} />
    </View>
  );
}
