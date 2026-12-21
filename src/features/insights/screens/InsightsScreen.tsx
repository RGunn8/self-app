import { router } from 'expo-router';
import { Database, X } from 'lucide-react-native';
import { useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useShallow } from 'zustand/react/shallow';

import { ProTeaser } from '@/features/billing/components/ProTeaser';
import { usePro } from '@/features/billing/views';
import { WeekStrip } from '@/features/days/components/WeekStrip';
import { formatSteps, stepsByIdentity } from '@/features/days/domain';
import { useSteps } from '@/features/days/views';
import { pausedLabel } from '@/features/identities/components/IdentityCard';
import { formatDelta, scoreOf } from '@/features/identities/domain';
import { type IdentityView, identityInputs, useIdentityViews } from '@/features/identities/views';
import { clearDismissed, dismissInsight, insightKey, undismissInsight, useDismissed } from '@/features/insights/dismissed';
import { groupAlignRows, intendedVsActual, overallAlignment, uniqueAlignRows, weekHonesty } from '@/features/insights/align';
import { computeInsights, earlyObservations, type Insight, INSIGHTS_MIN_DAYS } from '@/features/insights/domain';
import { plansKept } from '@/features/planning/domain';
import { usePlanData } from '@/features/planning/views';
import { returnRate } from '@/features/systems/domain';
import { recoveryDataOf } from '@/features/systems/views';
import { APP_STEPS, UnlockPath } from '@/features/progress/components/UnlockPath';
import { appUnlockPath, votesList, weeklyVotes } from '@/features/progress/domain';
import { milestones } from '@/features/progress/milestones';
import { BalanceList } from '@/features/balance/components/BalanceList';
import { logDataOf } from '@/features/progress/views';
import { Bar, Sparkline } from '@/shared/components/charts';
import { Pager } from '@/shared/components/Pager';
import { toast } from '@/shared/components/toast';
import { Avatar, Card, Chip, HeaderAction, ICON_STROKE, Overline, Pill, Row, SectionTitle } from '@/shared/components/ui';
import { fmt, monthStart, weekStart } from '@/shared/lib/dates';
import { pointsOf, useData } from '@/shared/store/data';
import { accentFor, useTheme } from '@/shared/theme';

/** The week so far in a sentence, with the numbers behind it as chips. */
function ThisWeek() {
  const s = useData();
  const t = s.day;
  const planning = s.settings.planningEnabled;
  const data = usePlanData();
  const { week } = useSteps(weekStart(t), 1);
  const { kept, total } = useMemo(() => plansKept(weekStart(t), t, data), [t, data]);
  const sessions = data.completions.filter((c) => c.date >= weekStart(t) && c.date <= t).length;
  const recovery = recoveryDataOf(s);
  const returns = data.systems.reduce(
    (acc, system) => {
      const stats = returnRate(system, recovery, t, 7);
      return { returns: acc.returns + stats.returns, misses: acc.misses + stats.misses };
    },
    { returns: 0, misses: 0 },
  );
  const summary =
    planning && total > 0
      ? `You’ve kept ${kept} of ${total} ${total === 1 ? 'plan' : 'plans'} so far${week.total ? `, and moved ${formatSteps(week.total)} forward` : ''}.`
      : week.total
        ? `You’ve moved ${formatSteps(week.total)} forward so far.`
        : 'The week is still open. Whatever you do next counts.';
  const chips = [
    planning && total > 0 ? `${kept} of ${total} plans kept` : null,
    week.rated ? `${formatSteps(week.total)} forward` : null,
    sessions ? `${sessions} system ${sessions === 1 ? 'session' : 'sessions'}` : null,
    returns.misses ? `Returned after ${returns.returns} of ${returns.misses} misses` : null,
  ].filter((c): c is string => c !== null);
  return (
    <View className="gap-2">
      <Text className="font-body text-body-sm text-muted">{summary}</Text>
      {chips.length ? (
        <Row className="flex-wrap">
          {chips.map((c) => (
            <Chip key={c} label={c} />
          ))}
        </Row>
      ) : null}
    </View>
  );
}

/** Your steps forward: this month, the best day, each identity's share, and this week at a glance. */
function StepsCard() {
  const p = useTheme();
  const t = useData((s) => s.day);
  const identities = useData((s) => s.identities);
  const identitySteps = useData((s) => s.identitySteps);
  const { week, month, allTime } = useSteps(weekStart(t), 1);
  const byIdentity = useMemo(() => stepsByIdentity(identitySteps, monthStart(t), t), [identitySteps, t]);
  const rows = identities
    .filter((i) => byIdentity.has(i.id))
    .map((i) => ({ identity: i, steps: byIdentity.get(i.id)! }))
    .sort((a, b) => b.steps - a.steps);
  const most = rows[0]?.steps ?? 0;
  return (
    <Card onPress={() => router.push({ pathname: '/steps/[weekStart]', params: { weekStart: weekStart(t) } })} className="gap-4">
      <Row className="items-end justify-between">
        <View>
          <Overline>Steps forward · {fmt.month(t)}</Overline>
          <Text className="font-heading text-metric-xl text-ink" accessibilityLabel={`${formatSteps(month.total)} forward this month`}>
            {month.total}
          </Text>
        </View>
        <View className="items-end gap-1">
          {month.best ? <Pill label={`Best day ${month.best}`} bg={p.accent} fg={p.onAccent} /> : null}
          <Text className="font-body-semibold text-caption text-muted">{formatSteps(allTime.total)} all time</Text>
        </View>
      </Row>
      {rows.length ? (
        <View className="gap-2.5">
          {rows.map(({ identity, steps }) => {
            const acc = accentFor(p, identity.accent);
            return (
              <View key={identity.id} className="gap-1">
                <Row className="justify-between">
                  <Text numberOfLines={1} className="flex-1 font-body-semibold text-label text-ink">
                    {identity.name}
                  </Text>
                  <Text className="font-body text-caption text-muted">{formatSteps(steps)}</Text>
                </Row>
                <Bar ratio={most ? steps / most : 0} color={acc.base} track={acc.tint} thickness={6} label={`${identity.name}: ${formatSteps(steps)} this month`} />
              </View>
            );
          })}
        </View>
      ) : null}
      <WeekStrip days={week.days} today={t} size={30} />
      {allTime.rated === 0 ? (
        <Text className="font-body text-caption text-muted">
          Each evening, rate how far you got from 0 to 10, overall and for the identities that moved. Your steps add up here, and never count against you.
        </Text>
      ) : null}
    </Card>
  );
}

/** Each identity's alignment, where its headline tracker is heading, and the change from a month ago. */
/** What an identity's score is waiting for, in a few words. Null once it's scored. */
function waitingFor(view: Pick<IdentityView, 'alignment' | 'links' | 'pause'>): string | null {
  const a = view.alignment;
  switch (a.status) {
    case 'scored':
      return null;
    case 'baseline':
      return a.daysToGo === 1 ? 'First score tomorrow' : `First score in ${a.daysToGo} days`;
    case 'paused':
      return view.pause ? `${pausedLabel(view.pause)}, not counted against you` : 'Paused, not counted against you';
    default:
      return view.links.length ? 'Log one of its trackers to score it' : 'Add a tracker to score it';
  }
}

/** While the first data builds up: what unlocks next, and when. Gone once it has all arrived. */
function GettingStarted() {
  const p = useTheme();
  const s = useData();
  const steps = useMemo(
    () => appUnlockPath(identityInputs(s), s.points, s.day),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [s.version],
  );
  if (s.identities.length === 0 || steps.every((x) => x.state === 'done')) return null;
  return <UnlockPath title="What unlocks as you log" steps={steps} copy={APP_STEPS} accent={{ base: p.accent, tint: p.chip, deep: p.accent }} />;
}

const KIND: Record<Insight['type'], string> = { split: 'What works', metricTrend: 'Trend', alignmentShift: 'Shift', early: 'Early sign' };

/** Patterns in what you've logged, one card each: what kind it is, what it says, and what it's based on. */
function WorthALook() {
  const p = useTheme();
  const s = useData();
  const result = useMemo(
    () => computeInsights(identityInputs(s), s.points, s.day),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [s.version],
  );
  const early = useMemo(
    () => (result.status === 'waiting' ? earlyObservations(identityInputs(s), s.points, s.day) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [s.version, result.status],
  );
  const dismissed = useDismissed();
  const hidden = new Set(dismissed.map((d) => d.id));
  const found: Insight[] = result.status === 'ready' ? result.insights : early;
  const all = found.filter((n) => !hidden.has(insightKey(n)));
  const hiddenCount = found.length - all.length;
  // A split (this vs. that) reads best as a chart, so it leads when there is one.
  const list = [...all.filter((n) => n.type === 'split'), ...all.filter((n) => n.type !== 'split')].slice(0, 4);
  const hide = (n: Insight) => {
    const key = insightKey(n);
    dismissInsight(key);
    toast('Card hidden', { label: 'Undo', onPress: () => undismissInsight(key) });
  };
  const accentOf = (n: Insight) => accentFor(p, s.identities.find((x) => x.id === n.identityIds[0])?.accent);

  return (
    <View className="gap-3">
      <Overline>Worth a look</Overline>
      {result.status === 'waiting' ? (
        <View className="gap-2">
          <Text className="font-body text-body-sm text-muted">
            Patterns sharpen after {INSIGHTS_MIN_DAYS} days. {result.daysToGo} to go; here’s what’s already true.
          </Text>
          <Bar ratio={(INSIGHTS_MIN_DAYS - result.daysToGo) / INSIGHTS_MIN_DAYS} color={p.neutral[700]} track={p.chip} thickness={6} label="Progress toward full patterns" />
        </View>
      ) : null}
      {list.length === 0 ? (
        <Card className="p-[18px]">
          <Text className="font-body text-body-sm text-muted">You’re all caught up. When something changes or lines up, it’ll show here.</Text>
        </Card>
      ) : (
        list.map((n) => {
          const acc = accentOf(n);
          return (
            <Card key={insightKey(n)} className="gap-2.5 p-[18px]">
              <Row>
                <View className="h-2 w-2 rounded-full" style={{ backgroundColor: acc.base }} />
                <View className="flex-1">
                  <Overline color={p.accentText}>
                    {KIND[n.type]} · {n.who}
                  </Overline>
                </View>
                <Pressable onPress={() => hide(n)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Hide this card" className="-m-1 p-1">
                  <X size={16} color={p.textMuted} strokeWidth={ICON_STROKE} />
                </Pressable>
              </Row>
              <Text className="font-heading text-heading-card text-ink">{n.text}</Text>
              {n.type === 'split' ? (
                <View className="gap-3">
                  {n.bars.map((b, j) => (
                    <View key={b.label} className="gap-1">
                      <Row className="justify-between">
                        <Text className="font-body-semibold text-label text-muted">{b.label}</Text>
                        <Text className="font-body-bold text-label text-ink">{b.value}</Text>
                      </Row>
                      <Bar ratio={b.ratio} color={j === 0 ? acc.base : p.neutral[500]} track={p.chip} thickness={12} label={b.label} />
                    </View>
                  ))}
                </View>
              ) : null}
              <Row className="gap-1.5">
                <Database size={13} color={p.textMuted} strokeWidth={ICON_STROKE} />
                <Text className="flex-1 font-body text-caption text-muted">{n.basis}</Text>
              </Row>
            </Card>
          );
        })
      )}
      {hiddenCount > 0 ? (
        <View className="self-start">
          <HeaderAction label={`Show ${hiddenCount} hidden`} onPress={clearDismissed} />
        </View>
      ) : null}
    </View>
  );
}

const MILESTONES_SHOWN = 5;

/** Round numbers reached: the 100th run, 500 miles in total. */
function Milestones() {
  const p = useTheme();
  const { metrics, pointsByMetric, links, identities } = useData(
    useShallow((s) => ({ metrics: s.metrics, pointsByMetric: s.pointsByMetric, links: s.links, identities: s.identities })),
  );
  const list = useMemo(
    () => milestones(metrics, (id) => pointsOf({ pointsByMetric }, id)).slice(0, MILESTONES_SHOWN),
    [metrics, pointsByMetric],
  );
  if (list.length === 0) return null;
  const accentOf = (metricId: string) => accentFor(p, identities.find((i) => i.id === links.find((l) => l.metricId === metricId)?.identityId)?.accent);
  return (
    <View className="gap-3">
      <SectionTitle title="Milestones" />
      <Card className="gap-3">
        {list.map((m) => (
          <Row key={`${m.metricId}:${m.amount}`} className="gap-3">
            <View className="h-8 w-8 items-center justify-center rounded-full" style={{ backgroundColor: accentOf(m.metricId).tint }}>
              <Text className="font-body-bold text-caption" style={{ color: accentOf(m.metricId).deep }}>
                ★
              </Text>
            </View>
            <Text className="flex-1 font-body-semibold text-body-sm text-ink">{m.text}</Text>
            <Text className="font-body text-caption text-muted">{fmt.short(m.day)}</Text>
          </Row>
        ))}
      </Card>
    </View>
  );
}

function TrackerRows({ rows }: { rows: ReturnType<typeof intendedVsActual> }) {
  const p = useTheme();
  const identities = useData((s) => s.identities);
  return (
    <Card className="gap-4">
      {rows.map((r) => {
        const acc = accentFor(p, identities.find((i) => i.id === r.identityId)?.accent);
        return (
          <Pressable key={`${r.identityId}:${r.metric.id}`} onPress={() => router.push({ pathname: '/metric/[id]', params: { id: r.metric.id } })} accessibilityRole="button" className="gap-1.5">
            <View className="gap-0.5">
              <Text numberOfLines={1} className="font-body-bold text-[15px] text-ink">
                {r.metric.name}
              </Text>
              <Text className="font-body-semibold text-caption text-muted">
                {r.actual} / {r.intended}
              </Text>
            </View>
            <Bar ratio={Math.min(1, r.ratio)} color={r.behind ? p.neutral[500] : acc.base} track={p.chip} thickness={8} label={`${r.metric.name}: ${r.actual} of ${r.intended}`} />
          </Pressable>
        );
      })}
    </Card>
  );
}

/** Overview: trackers grouped by identity, then the week's patterns. */
function OverviewPage() {
  const s = useData();
  const views = useIdentityViews();
  const rows = intendedVsActual(s.metrics, s.links, s.identities, (id) => pointsOf(s, id), s.day);
  const groups = groupAlignRows(rows, views.map((v) => v.identity.id));
  const honesty = weekHonesty(uniqueAlignRows(rows), overallAlignment(views));
  const pro = usePro();
  return (
    <>
      {groups.length ? (
        <View className="gap-3">
          <SectionTitle title="Intended vs actual" caption="Each identity’s trackers, aim against what you logged." />
          {groups.map((g) => (
            <View key={g.identityId} className="gap-2">
              <Text className="font-body-bold text-overline uppercase text-muted">{g.identityName}</Text>
              <TrackerRows rows={g.rows} />
            </View>
          ))}
        </View>
      ) : null}
      {honesty.oneChange ? (
        <Card className="gap-2">
          <Overline>One change</Overline>
          <Text className="font-body text-body-md text-ink">{honesty.oneChange}</Text>
        </Card>
      ) : null}
      <HeaderAction label="See last week" onPress={() => router.push('/week/latest')} />
      <GettingStarted />
      {pro ? (
        <WorthALook />
      ) : (
        <ProTeaser feature="insights" title="What helps, and your milestones" body="See the patterns behind your best weeks, like what you do more of when you sleep well, and every milestone you reach." />
      )}
      <StepsCard />
      <View className="gap-3">
        <SectionTitle title="Where your wins went" caption="Each identity’s last four weeks, side by side." />
        <BalanceList />
      </View>
      {pro ? <Milestones /> : null}
    </>
  );
}

/** One identity’s alignment: score, trend, trackers, and this week’s votes. */
function IdentityAlignPage({ view }: { view: IdentityView }) {
  const p = useTheme();
  const s = useData();
  const logData = useData(useShallow(logDataOf));
  const acc = accentFor(p, view.identity.accent);
  const score = scoreOf(view.alignment);
  const up = view.delta !== null && view.delta > 0;
  const rows = intendedVsActual(s.metrics, s.links, s.identities, (id) => pointsOf(s, id), s.day).filter((r) => r.identityId === view.identity.id);
  const weeks = weeklyVotes(votesList(view.identity.id, logData, view.identity.restartedAt), s.day);
  const wins = weeks[weeks.length - 1] ?? 0;
  return (
    <>
      <Card onPress={() => router.push(`/identity/${view.identity.id}`)} className="gap-3">
        <Row className="gap-3">
          <Avatar marker={view.identity.marker} tint={acc.tint} size={44} />
          <View className="flex-1">
            <Text className="font-heading text-heading-card text-ink">{view.identity.name}</Text>
            <Text className="font-body text-caption text-muted">{waitingFor(view) ?? view.headline?.metric.name ?? 'No trackers yet'}</Text>
          </View>
          <View className="items-end">
            <Text className="font-heading text-metric-xl text-ink">{score !== null ? `${score}%` : '–'}</Text>
            {view.delta !== null ? (
              <Text className="font-body-semibold text-caption" style={{ color: up ? p.positive : p.textMuted }}>
                {formatDelta(view.delta)}
              </Text>
            ) : null}
          </View>
        </Row>
        {view.headline ? <Sparkline values={view.headline.spark} color={acc.base} width={220} height={36} /> : null}
        <Text className="font-body text-caption text-muted">
          {wins} {wins === 1 ? 'win' : 'wins'} this week
        </Text>
      </Card>
      {rows.length ? <TrackerRows rows={rows} /> : <Text className="font-body text-body-sm text-muted">Add a tracker to see intended vs actual.</Text>}
    </>
  );
}

/** Align: a short header, then swipe between the overview and each identity. */
export default function InsightsScreen() {
  const insets = useSafeAreaInsets();
  const views = useIdentityViews();
  const aligned = overallAlignment(views);
  const pages = [
    { key: 'overview', label: 'Overview', children: <OverviewPage /> },
    ...views.map((view) => ({ key: view.identity.id, label: view.identity.name, children: <IdentityAlignPage view={view} /> })),
  ];
  return (
    <View className="flex-1 bg-bg" style={{ paddingTop: insets.top, paddingBottom: 80 }}>
      <View className="gap-3 px-gutter pb-2 pt-3">
        <View className="gap-1">
          <Text className="font-body text-body-sm text-muted">Swipe to see each identity</Text>
          <Text className="font-heading text-display-lg text-ink">Align</Text>
        </View>
        <Row className="items-end justify-between">
          <View>
            <Overline>Alignment</Overline>
            <Text className="font-heading text-metric-xl text-ink">{aligned !== null ? `${aligned}%` : '–'}</Text>
          </View>
        </Row>
        <ThisWeek />
      </View>
      <Pager pages={pages} />
    </View>
  );
}
