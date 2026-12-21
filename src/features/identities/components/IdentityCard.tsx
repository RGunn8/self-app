import { router } from 'expo-router';
import { useMemo } from 'react';
import { Text, View } from 'react-native';
import { useShallow } from 'zustand/react/shallow';

import type { PauseRange } from '@/features/identities/domain';
import type { IdentityView } from '@/features/identities/views';
import { formatValue, periodLabel, STATUS_LABEL } from '@/features/metrics/domain';
import { votesList, weeklyVotes } from '@/features/progress/domain';
import { logDataOf } from '@/features/progress/views';
import { WeekBars } from '@/shared/components/charts';
import { Avatar, Card, Pill, Row } from '@/shared/components/ui';
import { fmt } from '@/shared/lib/dates';
import { useData } from '@/shared/store/data';
import { accentFor, useTheme } from '@/shared/theme';

/** "Paused until Nov 20", or "Paused" when it has no end date. */
export function pausedLabel(pause: Pick<PauseRange, 'endDate'>): string {
  return pause.endDate ? `Paused until ${fmt.short(pause.endDate)}` : 'Paused';
}

/** "2 more than last week", said plainly and never as a loss. */
export function weekComparison(now: number, last: number): string {
  if (now === last) return last === 0 ? 'A fresh week' : 'Same as last week';
  if (now > last) return `${now - last} more than last week`;
  return `Last week ${last}`;
}

export function IdentityCard({ view }: { view: IdentityView }) {
  const p = useTheme();
  const acc = accentFor(p, view.identity.accent);
  const h = view.headline;
  const paused = !!view.pause;
  const logData = useData(useShallow(logDataOf));
  const day = useData((s) => s.day);
  const weeks = useMemo(() => weeklyVotes(votesList(view.identity.id, logData, view.identity.restartedAt), day), [view.identity.id, view.identity.restartedAt, logData, day]);
  const now = weeks[weeks.length - 1];
  const last = weeks[weeks.length - 2];
  return (
    <Card onPress={() => router.push(`/identity/${view.identity.id}`)} className={paused ? 'opacity-70' : undefined}>
      <Row className="justify-between">
        <Row className="flex-1">
          <Avatar marker={view.identity.marker} tint={acc.tint} />
          <Text numberOfLines={1} className="font-heading text-heading-card text-ink shrink">
            {view.identity.name}
          </Text>
        </Row>
        {view.pause ? <Pill label={pausedLabel(view.pause)} bg={acc.tint} fg={acc.deep} /> : null}
      </Row>
      <Row className="items-end justify-between gap-4">
        <View className="flex-1 gap-0.5">
          <Row className="items-baseline gap-1.5">
            <Text className="font-body-bold text-metric-lg text-ink">{now}</Text>
            <Text className="font-body-semibold text-label text-muted">{now === 1 ? 'win this week' : 'wins this week'}</Text>
          </Row>
          <Text className="font-body-semibold text-label" style={{ color: now > last ? p.positive : p.textMuted }}>
            {weekComparison(now, last)}
          </Text>
        </View>
        <View className="w-[120px]">
          <WeekBars values={weeks} color={acc.base} track={acc.tint} label={`Wins per week, last ${weeks.length} weeks`} />
        </View>
      </Row>
      {h ? (
        <Text numberOfLines={1} className="font-body text-caption text-muted">
          {h.metric.name} · {h.trend.current !== null ? `${formatValue(h.trend.current)} ${periodLabel(h.metric)}` : 'nothing logged yet'}
          {h.trend.current !== null && h.trend.status !== 'steady' ? ` · ${STATUS_LABEL[h.trend.status]}` : ''}
        </Text>
      ) : (
        <Text className="font-body text-body-sm text-muted">
          Add something to track to see how you’re living as {view.identity.name}.
        </Text>
      )}
    </Card>
  );
}
