import { Pressable, Text, View } from 'react-native';

import { formatSteps, type WeekDay } from '@/features/days/domain';
import { MAX_STEPS } from '@/features/days/model';
import { cx } from '@/shared/lib/cx';
import { fmt, weekdayInitial } from '@/shared/lib/dates';
import { useTheme } from '@/shared/theme';

const LABEL: Record<Exclude<WeekDay['status'], 'rated'>, string> = {
  open: 'not rated yet',
  none: 'no intention set',
  future: 'still to come',
};

/** Seven days, Monday first: a rated day fills by its steps, dashed while waiting for a rating. */
export function WeekStrip({ days, today, size = 36, onPressDay }: { days: WeekDay[]; today: string; size?: number; onPressDay?: (day: WeekDay) => void }) {
  const p = useTheme();
  return (
    <View className="flex-row justify-between">
      {days.map((d) => (
        <Pressable
          key={d.day}
          disabled={!onPressDay}
          onPress={() => onPressDay?.(d)}
          accessibilityLabel={`${fmt.dowShort(d.day)}: ${d.steps !== null ? formatSteps(d.steps) : LABEL[d.status as keyof typeof LABEL]}`}
          className="items-center gap-1">
          <View
            className={cx(
              'items-center justify-center overflow-hidden rounded-full',
              (d.status === 'rated' || d.status === 'none') && 'bg-chip',
              d.status === 'open' && 'border-[1.5px] border-dashed border-field-border',
              d.status === 'future' && 'border-[1.5px] border-divider',
            )}
            style={{ width: size, height: size }}>
            {d.steps !== null ? (
              <>
                <View className="absolute bottom-0 left-0 right-0" style={{ height: (size * d.steps) / MAX_STEPS, backgroundColor: p.accent }} />
                <Text className="font-body-bold text-[11px]" style={{ color: d.steps >= MAX_STEPS / 2 ? p.onAccent : p.text }}>
                  {d.steps}
                </Text>
              </>
            ) : null}
          </View>
          <Text className={cx('text-[11px]', d.day === today ? 'font-body-bold text-ink' : 'font-body-semibold text-muted')}>{weekdayInitial(d.day)}</Text>
        </Pressable>
      ))}
    </View>
  );
}
