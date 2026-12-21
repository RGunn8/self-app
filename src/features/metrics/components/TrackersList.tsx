import { router } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { supportersOf } from '@/features/identities/views';
import { LogCalendar } from '@/features/logging/components/LogCalendar';
import { formatAmount } from '@/features/metrics/domain';
import { formatTracker, lastSevenDays, trackerKind, weekAndLast } from '@/features/metrics/trackers';
import { WeekBars } from '@/shared/components/charts';
import { Card, HeaderAction, ICON_STROKE, Row, Segmented } from '@/shared/components/ui';
import { weekdayInitial, weekStart } from '@/shared/lib/dates';
import { pointsOf, useData } from '@/shared/store/data';
import { accentFor, useTheme } from '@/shared/theme';

const PERIOD_WORD = { day: 'a day', week: 'a week', month: 'a month' } as const;

/** "aim 15 mi a week", "aim 10h 45m a week", "aim 5 days a week"; "limit" for at-most trackers. */
function aimLine(m: Parameters<typeof formatTracker>[0] & { target: number; period: keyof typeof PERIOD_WORD; direction: 'atLeast' | 'atMost' }) {
  const amount = trackerKind(m) === 'yesno' ? `${m.target} days` : trackerKind(m) === 'number' ? formatAmount(m.target, m.unit) : formatTracker(m, m.target);
  return `${m.direction === 'atMost' ? 'limit' : 'aim'} ${amount} ${PERIOD_WORD[m.period]}`;
}

type TrackersView = 'list' | 'calendar';

/** Areas → Trackers: every tracker's week against its aim, or the month's log history. */
export function TrackersList() {
  const p = useTheme();
  const s = useData();
  const t = s.day;
  const [view, setView] = useState<TrackersView>('list');
  const rows = s.metrics.map((m) => {
    const pts = pointsOf(s, m.id);
    return { m, who: supportersOf(s, m.id), week: weekAndLast(m, pts, t), days: lastSevenDays(m, pts, t) };
  });
  const ws = weekStart(t);
  const logsThisWeek = s.entries.filter((e) => s.metrics.some((m) => m.id === e.metricId) && new Date(e.loggedAt) >= new Date(`${ws}T00:00:00`)).length;
  const newTracker = () => router.push('/tracker-form');

  return (
    <View className="gap-3">
      <Row className="justify-between">
        <Text className="font-body-semibold text-caption text-muted">
          {rows.length} {rows.length === 1 ? 'tracker' : 'trackers'} · {logsThisWeek} {logsThisWeek === 1 ? 'log' : 'logs'} this week
        </Text>
        <Row className="gap-3">
          <HeaderAction label="History" onPress={() => router.push('/history')} />
          <HeaderAction label="New tracker" onPress={newTracker} />
        </Row>
      </Row>
      <Segmented
        accessibilityLabel="List or calendar"
        options={[
          { key: 'list', label: 'List' },
          { key: 'calendar', label: 'Calendar' },
        ]}
        value={view}
        onChange={setView}
      />
      {view === 'calendar' ? <LogCalendar /> : null}
      {view === 'list' && rows.length === 0 ? (
        <Card className="gap-2 p-5">
          <Text className="font-heading text-heading-card text-ink">Nothing tracked yet</Text>
          <Text className="font-body text-body-sm text-muted">A tracker is a number, time, money or a yes/no you log as you go. Each log is a vote for the identities it serves.</Text>
        </Card>
      ) : null}
      {view === 'list' ? rows.map(({ m, who, week, days }) => {
        const acc = accentFor(p, who[0]?.accent);
        return (
          <Card key={m.id} onPress={() => router.push({ pathname: '/metric/[id]', params: { id: m.id } })} className="gap-3">
            <Row className="justify-between gap-3">
              <View className="flex-1 gap-0.5">
                <Text numberOfLines={1} className="font-heading text-heading-card text-ink">
                  {m.name}
                </Text>
                <Text numberOfLines={1} className="font-body text-caption text-muted">
                  {[who.map((i) => i.name).join(' · ') || 'No identity yet', aimLine(m)].join(' · ')}
                </Text>
              </View>
              <Pressable
                onPress={() => router.push({ pathname: '/log', params: { metricId: m.id } })}
                accessibilityRole="button"
                accessibilityLabel={`Log ${m.name}`}
                className="h-9 flex-row items-center gap-1 rounded-pill bg-chip px-3 active:bg-neutral-300">
                <Plus size={14} color={p.text} strokeWidth={ICON_STROKE} />
                <Text className="font-body-bold text-[13px] text-ink">Log</Text>
              </Pressable>
            </Row>
            <Text className="font-body-semibold text-label text-ink">
              {formatTracker(m, week.now)} this week
              <Text className="font-body text-label text-muted"> · last week {formatTracker(m, week.last)}</Text>
            </Text>
            <View className="gap-1">
              <WeekBars values={days.map((d) => d.value)} color={acc.base} track={acc.tint} height={32} label={`${m.name}, last 7 days`} />
              <Row className="gap-1">
                {days.map((d) => (
                  <Text key={d.day} className="flex-1 text-center font-body-semibold text-[11px] text-muted">
                    {weekdayInitial(d.day)}
                  </Text>
                ))}
              </Row>
            </View>
          </Card>
        );
      }) : null}
    </View>
  );
}
