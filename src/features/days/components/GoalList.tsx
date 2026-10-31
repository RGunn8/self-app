import { Check } from 'lucide-react-native';
import { Pressable, Text, View } from 'react-native';

import type { GoalProgress } from '@/features/days/domain';
import { formatAmount, formatValue } from '@/features/metrics/domain';
import { Bar } from '@/shared/components/charts';
import { Row } from '@/shared/components/ui';
import { cx } from '@/shared/lib/cx';
import { useTheme } from '@/shared/theme';

/** "620 / 500 words", or "1 · limit 2 drinks" for a tracker kept under a limit. */
export function goalText({ goal, metric, value }: GoalProgress) {
  return metric.direction === 'atMost'
    ? `${formatValue(value)} · limit ${formatAmount(goal.target, metric.unit)}`
    : `${formatValue(value)} / ${formatAmount(goal.target, metric.unit)}`;
}

/**
 * The day's win trackers and how far along each one is. `planned` shows targets only (a day that
 * hasn't happened yet); `onLog` adds a quick log button to each tracker not yet met.
 */
export function GoalList({ goals, bars = true, planned = false, onLog }: { goals: GoalProgress[]; bars?: boolean; planned?: boolean; onLog?: (metricId: string) => void }) {
  const p = useTheme();
  return (
    <View className="gap-3">
      {goals.map((g) => {
        const ratio = g.metric.direction === 'atLeast' ? Math.min(1, g.goal.target > 0 ? g.value / g.goal.target : 1) : g.met ? 1 : 0;
        return (
          <View key={g.goal.id} className="gap-1.5" accessibilityLabel={`${g.metric.name}: ${goalText(g)}${g.met ? ', met' : ''}`}>
            <Row className="gap-2.5">
              <View className={cx('h-5 w-5 items-center justify-center rounded-full', g.met && !planned ? 'bg-accent' : 'border-[1.5px] border-field-border')}>
                {g.met && !planned ? <Check size={12} color={p.onAccent} strokeWidth={3.5} /> : null}
              </View>
              <Text className="flex-1 font-body-semibold text-body-sm text-ink" numberOfLines={1}>
                {g.metric.name}
              </Text>
              <Text className="font-body text-caption text-muted">
                {planned ? `${g.metric.direction === 'atMost' ? 'at most ' : ''}${formatAmount(g.goal.target, g.metric.unit)}` : goalText(g)}
              </Text>
              {onLog && !g.met ? (
                <Pressable
                  onPress={() => onLog(g.metric.id)}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={`Log ${g.metric.name}`}
                  className="rounded-pill bg-chip px-2.5 py-1 active:bg-neutral-300">
                  <Text className="font-body-bold text-caption text-ink">+ Log</Text>
                </Pressable>
              ) : null}
            </Row>
            {bars && !planned && g.metric.direction === 'atLeast' ? <Bar ratio={ratio} color={p.accent} track={p.chip} thickness={6} /> : null}
          </View>
        );
      })}
    </View>
  );
}
