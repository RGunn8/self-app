import { useMemo } from 'react';
import { Text, View } from 'react-native';

import { analyzeTracker } from '@/features/metrics/analysis';
import type { EntryPoint } from '@/features/metrics/domain';
import type { Metric } from '@/features/metrics/model';
import { metricsRepo } from '@/features/metrics/repo';
import { formatTracker } from '@/features/metrics/trackers';
import { toast } from '@/shared/components/toast';
import { Button, Card, Overline } from '@/shared/components/ui';

/** What the tracker's history says, read on the phone; a better-fitting target is one tap away. */
export function TrackerPatterns({ metric, points, asOf, excluded }: { metric: Metric; points: EntryPoint[]; asOf: string; excluded?: Set<string> }) {
  const findings = useMemo(() => analyzeTracker(metric, points, asOf, excluded), [metric, points, asOf, excluded]);
  if (findings.length === 0) return null;

  const setTarget = (target: number) => {
    const { name, aggregation, unit, period, direction, source, defaultAmount, step } = metric;
    metricsRepo.update(metric.id, { name, aggregation, unit, target, period, direction, source, defaultAmount, step });
    toast(`${metric.direction === 'atMost' ? 'Limit' : 'Target'} set to ${formatTracker(metric, target)}`);
  };

  return (
    <View className="gap-2">
      <Overline>Patterns</Overline>
      <Card className="gap-4">
        {findings.map((f) => (
          <View key={f.type} className="gap-1">
            <Text className="font-body text-body-sm text-ink">{f.text}</Text>
            <Text className="font-body text-caption text-muted">{f.basis}</Text>
            {f.suggestedTarget !== undefined ? (
              <Button
                kind="secondary"
                className="mt-2"
                label={`Set ${metric.direction === 'atMost' ? 'limit' : 'target'} to ${formatTracker(metric, f.suggestedTarget)}`}
                onPress={() => setTarget(f.suggestedTarget!)}
              />
            ) : null}
          </View>
        ))}
      </Card>
    </View>
  );
}
