// Small, static pictures of each idea in the method, drawn with the app's own pieces.
import { Text, View } from 'react-native';

import { WeekStrip } from '@/features/days/components/WeekStrip';
import type { WeekDay } from '@/features/days/domain';
import { Avatar, Row } from '@/shared/components/ui';
import { addDays, today, weekStart } from '@/shared/lib/dates';
import { useTheme } from '@/shared/theme';

export function IdentitiesArt() {
  const p = useTheme();
  const people = [
    { marker: '🏃', name: 'Runner', acc: p.accents.runner },
    { marker: '🧸', name: 'Present parent', acc: p.accents.parent },
    { marker: '✍️', name: 'Writer', acc: p.accents.writer },
  ];
  return (
    <View className="gap-3">
      {people.map((x, i) => (
        <Row key={x.name} className="gap-3 rounded-pill py-2 pl-2 pr-5 self-start" style={{ backgroundColor: x.acc.tint, marginLeft: i * 28 }}>
          <Avatar marker={x.marker} tint={p.card} size={40} />
          <Text className="font-body-bold text-body-lg" style={{ color: x.acc.deep }}>
            {x.name}
          </Text>
        </Row>
      ))}
    </View>
  );
}

export function MeaningArt() {
  const p = useTheme();
  const acc = p.accents.runner;
  const rows = [
    { name: 'Running distance', value: '12 of 15 mi', fill: 0.8 },
    { name: 'Runs', value: '3 of 3', fill: 1 },
    { name: 'Sleep', value: '7.1 of 7.5 h', fill: 0.95 },
  ];
  return (
    <View className="gap-4 rounded-card bg-card p-5">
      <Row className="justify-between">
        <Row className="gap-2">
          <Avatar marker="🏃" tint={acc.tint} size={32} />
          <Text className="font-heading text-heading-card text-ink">Runner</Text>
        </Row>
        <Text className="font-heading text-metric-sm text-ink">86%</Text>
      </Row>
      {rows.map((r) => (
        <View key={r.name} className="gap-1.5">
          <Row className="justify-between">
            <Text className="font-body-semibold text-label text-ink">{r.name}</Text>
            <Text className="font-body text-caption text-muted">{r.value}</Text>
          </Row>
          <View className="h-2 overflow-hidden rounded-pill bg-chip">
            <View className="h-2 rounded-pill" style={{ width: `${r.fill * 100}%`, backgroundColor: acc.base }} />
          </View>
        </View>
      ))}
    </View>
  );
}

export function VotesArt() {
  const p = useTheme();
  const acc = p.accents.writer;
  const votes = [1, 1, 0, 1, 1, 1, 0, 1, 0, 1, 1, 1, 1, 0];
  return (
    <View className="gap-4 rounded-card bg-card p-5">
      <View className="flex-row flex-wrap gap-2.5">
        {votes.map((v, i) => (
          <View key={i} className="h-9 w-9 rounded-full" style={{ backgroundColor: v ? acc.base : p.chip }} />
        ))}
      </View>
      <Text className="font-body-semibold text-body-sm text-ink">10 votes for Writer in two weeks. The majority is yours.</Text>
    </View>
  );
}

export function SystemsArt() {
  const p = useTheme();
  const acc = p.accents.runner;
  const steps = ['Lay out kit', 'Warm-up walk', 'Run', 'Stretch'];
  return (
    <View className="gap-3 rounded-card bg-card p-5">
      <View className="self-start rounded-pill px-4 py-2" style={{ backgroundColor: acc.tint }}>
        <Text className="font-body-bold text-label" style={{ color: acc.deep }}>
          Cue · Tue, Thu, Sat after coffee
        </Text>
      </View>
      {steps.map((s, i) => (
        <Row key={s} className="gap-3">
          <View className="h-7 w-7 items-center justify-center rounded-full" style={{ backgroundColor: i < 2 ? acc.base : p.chip }}>
            <Text className="font-body-bold text-caption" style={{ color: i < 2 ? p.onAccent : p.textMuted }}>
              {i + 1}
            </Text>
          </View>
          <Text className="font-body-semibold text-body-md text-ink">{s}</Text>
        </Row>
      ))}
    </View>
  );
}

export function StepsArt() {
  const t = today();
  const ws = weekStart(t);
  const sample: (number | null)[] = [6, 8, 2, 7, 9, null, null];
  const days: WeekDay[] = sample.map((steps, i) => ({ day: addDays(ws, i), status: steps !== null ? 'rated' : i === 5 ? 'open' : 'future', steps, record: null }));
  return (
    <View className="gap-4 rounded-card bg-card p-5">
      <View className="gap-1">
        <Text className="font-body-bold text-overline uppercase text-muted">This morning</Text>
        <Text className="font-heading text-heading-card text-ink">Run before work, home for dinner</Text>
      </View>
      <Row className="justify-between border-t border-divider pt-4">
        <Text className="font-body-semibold text-label text-muted">This week</Text>
        <Text className="font-heading text-metric-sm text-ink">32 steps</Text>
      </Row>
      <WeekStrip days={days} today={addDays(ws, 5)} size={32} />
    </View>
  );
}
