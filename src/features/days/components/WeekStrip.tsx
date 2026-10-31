import { Check, Minus } from 'lucide-react-native';
import { Pressable, Text, View } from 'react-native';

import type { WeekDay } from '@/features/days/domain';
import { cx } from '@/shared/lib/cx';
import { fmt, weekdayInitial } from '@/shared/lib/dates';
import { useTheme } from '@/shared/theme';

const LABEL: Record<WeekDay['status'], string> = {
  won: 'won',
  lost: 'not this time',
  open: 'not reviewed yet',
  none: 'no intention set',
  future: 'still to come',
};

/** Seven days, Monday first: filled when won, a dash when not, dashed while waiting for a review. */
export function WeekStrip({ days, today, size = 36, onPressDay }: { days: WeekDay[]; today: string; size?: number; onPressDay?: (day: WeekDay) => void }) {
  const p = useTheme();
  const icon = Math.round(size * 0.45);
  return (
    <View className="flex-row justify-between">
      {days.map((d) => (
        <Pressable
          key={d.day}
          disabled={!onPressDay}
          onPress={() => onPressDay?.(d)}
          accessibilityLabel={`${fmt.dowShort(d.day)}: ${LABEL[d.status]}`}
          className="items-center gap-1">
          <View
            className={cx(
              'items-center justify-center rounded-full',
              d.status === 'won' && 'bg-accent',
              (d.status === 'lost' || d.status === 'none') && 'bg-chip',
              d.status === 'open' && 'border-[1.5px] border-dashed border-field-border',
              d.status === 'future' && 'border-[1.5px] border-divider',
            )}
            style={{ width: size, height: size }}>
            {d.status === 'won' ? <Check size={icon} color={p.onAccent} strokeWidth={3} /> : null}
            {d.status === 'lost' ? <Minus size={icon} color={p.textMuted} strokeWidth={3} /> : null}
          </View>
          <Text className={cx('text-[11px]', d.day === today ? 'font-body-bold text-ink' : 'font-body-semibold text-muted')}>{weekdayInitial(d.day)}</Text>
        </Pressable>
      ))}
    </View>
  );
}
