import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useShallow } from 'zustand/react/shallow';

import { ProTeaser } from '@/features/billing/components/ProTeaser';
import { usePro } from '@/features/billing/views';
import { WeekStrip } from '@/features/days/components/WeekStrip';
import { formatRecord, rangeRecord } from '@/features/days/domain';
import { useRecord, useResolvedDays } from '@/features/days/views';
import { formatDelta, scoreOf } from '@/features/identities/domain';
import { identityInputs, useIdentityViews } from '@/features/identities/views';
import { computeInsights, earlyObservations, type Insight, INSIGHTS_MIN_DAYS } from '@/features/insights/domain';
import { milestones } from '@/features/progress/milestones';
import { Bar, Sparkline } from '@/shared/components/charts';
import { Avatar, Card, EmptyState, Overline, Pill, Row, Screen, SectionTitle } from '@/shared/components/ui';
import { fmt, monthStart, weekStart } from '@/shared/lib/dates';
import { pointsOf, useData } from '@/shared/store/data';
import { accentFor, useTheme } from '@/shared/theme';

/** Your record of won days: this month, the streak, and this week at a glance. */
function RecordCard() {
  const p = useTheme();
  const t = useData((s) => s.day);
  const days = useResolvedDays();
  const { week, streak, allTime } = useRecord(weekStart(t), 1);
  const month = useMemo(() => rangeRecord(days, monthStart(t), t), [days, t]);
  return (
    <Card onPress={() => router.push({ pathname: '/wins/[weekStart]', params: { weekStart: weekStart(t) } })} className="gap-4">
      <Row className="items-end justify-between">
        <View>
          <Overline>Days won · {fmt.month(t)}</Overline>
          <Text className="font-heading text-metric-xl text-ink" accessibilityLabel={`${month.won} won, ${month.lost} not`}>
            {formatRecord(month.won, month.lost)}
          </Text>
        </View>
        <View className="items-end gap-1">
          {streak > 1 ? <Pill label={`${streak} in a row`} bg={p.accent} fg={p.onAccent} /> : null}
          <Text className="font-body-semibold text-caption text-muted">{formatRecord(allTime.won, allTime.lost)} all time</Text>
        </View>
      </Row>
      <WeekStrip days={week.days} today={t} size={30} />
    </Card>
  );
}

/** Each identity's alignment, where its headline tracker is heading, and the change from a month ago. */
function IdentityTrends() {
  const p = useTheme();
  const views = useIdentityViews();
  if (views.length === 0) return null;
  return (
    <View className="gap-3">
      <SectionTitle title="Your identities" caption="How each lines up over the last four weeks, and the trend behind it." />
      <Card className="gap-1 p-2">
        {views.map((v) => {
          const acc = accentFor(p, v.identity.accent);
          const score = scoreOf(v.alignment);
          const up = v.delta !== null && v.delta > 0;
          return (
            <Pressable
              key={v.identity.id}
              onPress={() => router.push(`/identity/${v.identity.id}`)}
              accessibilityRole="button"
              className="flex-row items-center gap-3 rounded-md px-2 py-2.5 active:bg-chip">
              <Avatar marker={v.identity.marker} tint={acc.tint} size={36} />
              <View className="flex-1 gap-0.5">
                <Text numberOfLines={1} className="font-body-bold text-[15px] text-ink">
                  {v.identity.name}
                </Text>
                <Text numberOfLines={1} className="font-body text-caption text-muted">
                  {v.headline?.metric.name ?? 'No trackers yet'}
                </Text>
              </View>
              {v.headline ? <Sparkline values={v.headline.spark} color={acc.base} width={72} height={28} /> : null}
              <View className="w-14 items-end">
                <Text className="font-body-bold text-label text-ink">{score !== null ? `${score}%` : '–'}</Text>
                {v.delta !== null ? (
                  <Text className="font-body-semibold text-caption" style={{ color: up ? p.positive : p.textMuted }}>
                    {formatDelta(v.delta)}
                  </Text>
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </Card>
    </View>
  );
}

/** The strongest pattern as a picture, then the rest as quiet lines. */
function WhatHelps() {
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
  const list: Insight[] = result.status === 'ready' ? result.insights : early;
  // A split (this vs. that) reads best as a chart, so it leads when there is one.
  const hero = list.find((n) => n.type === 'split') ?? list[0];
  const rest = list.filter((n) => n !== hero).slice(0, 3);
  const accentOf = (n: Insight) => accentFor(p, s.identities.find((x) => x.id === n.identityIds[0])?.accent);

  return (
    <View className="gap-3">
      <SectionTitle
        title="What helps"
        caption={result.status === 'waiting' ? `Patterns sharpen after ${INSIGHTS_MIN_DAYS} days. ${result.daysToGo} to go; here’s what’s already true.` : 'Patterns in what you’ve logged.'}
      />
      {result.status === 'waiting' ? (
        <Bar ratio={(INSIGHTS_MIN_DAYS - result.daysToGo) / INSIGHTS_MIN_DAYS} color={p.neutral[700]} track={p.chip} thickness={6} label="Progress toward full patterns" />
      ) : null}
      {!hero ? (
        <EmptyState title="Nothing stands out yet" body="Keep logging. When something changes or lines up, it’ll show here." />
      ) : (
        <>
          <Card tint={accentOf(hero).tint} className="gap-3">
            <Overline color={accentOf(hero).deep}>{hero.who}</Overline>
            <Text className="font-heading text-heading-card text-ink">{hero.text}</Text>
            {hero.type === 'split' ? (
              <View className="gap-3">
                {hero.bars.map((b, j) => (
                  <View key={b.label} className="gap-1">
                    <Row className="justify-between">
                      <Text className="font-body-semibold text-label text-muted">{b.label}</Text>
                      <Text className="font-body-bold text-label text-ink">{b.value}</Text>
                    </Row>
                    <Bar ratio={b.ratio} color={j === 0 ? accentOf(hero).base : p.neutral[500]} track={p.card} thickness={12} label={b.label} />
                  </View>
                ))}
              </View>
            ) : null}
            <Text className="font-body text-caption text-muted">{hero.basis}</Text>
          </Card>
          {rest.length ? (
            <Card className="gap-3">
              <Overline>Also true lately</Overline>
              {rest.map((n, i) => (
                <Row key={i} className="items-start gap-2.5">
                  <View className="mt-[7px] h-2 w-2 rounded-full" style={{ backgroundColor: accentOf(n).base }} />
                  <Text className="flex-1 font-body text-body-sm text-ink">{n.text}</Text>
                </Row>
              ))}
            </Card>
          ) : null}
        </>
      )}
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

/** How you're changing: your record, each identity's direction, what helps, and milestones. */
export default function ProgressScreen() {
  const pro = usePro();
  return (
    <Screen contentContainerClassName="pt-3" bottomInset={80}>
      <View className="gap-2">
        <Text className="font-body text-body-sm text-muted">How you’re changing</Text>
        <Text className="font-heading text-display-lg text-ink">Progress</Text>
      </View>
      <RecordCard />
      <IdentityTrends />
      {pro ? (
        <>
          <WhatHelps />
          <Milestones />
        </>
      ) : (
        <ProTeaser feature="insights" title="What helps, and your milestones" body="See the patterns behind your best weeks, like what you do more of when you sleep well, and every milestone you reach." />
      )}
    </Screen>
  );
}
