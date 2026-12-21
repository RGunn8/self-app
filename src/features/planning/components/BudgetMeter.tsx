import { Text, View } from 'react-native';

import { budgetNote, type Load } from '@/features/planning/budget';
import { formatMins } from '@/features/planning/mins';
import { SegmentBar } from '@/shared/components/charts';
import { Row } from '@/shared/components/ui';
import { useData } from '@/shared/store/data';
import { accentFor, useTheme } from '@/shared/theme';

/** "2h 20m planned of 5h", with the day's time as a bar in identity colors; done time fades. */
export function BudgetMeter({ load, hours, note }: { load: Load; hours: number; note?: string }) {
  const p = useTheme();
  const identities = useData((s) => s.identities);
  const cap = hours * 60;
  const over = load.mins > cap;
  // Something for no identity takes a neutral color.
  const colorOf = (id: string | null) => (id ? accentFor(p, identities.find((i) => i.id === id)?.accent).base : p.neutral[600]);
  return (
    <View className="gap-1.5">
      <Row className="items-baseline justify-between">
        <Text className="font-body-bold text-[13px] leading-[18px] text-ink">
          {formatMins(load.mins)} planned of {hours}h
        </Text>
        <Text className="font-body-semibold text-caption" style={{ color: over ? p.accentText : p.textMuted }}>
          {note ?? budgetNote(load.mins, cap)}
        </Text>
      </Row>
      <SegmentBar
        segments={load.parts.map((x) => ({ color: colorOf(x.identityId), faded: x.done, weight: x.mins }))}
        slots={cap}
        track={p.chip}
        label={`${formatMins(load.mins)} planned of ${hours} hours`}
      />
      {load.unestimated ? (
        <Text className="font-body text-caption text-muted">
          {load.unestimated} without an estimate {load.unestimated === 1 ? 'isn’t' : 'aren’t'} counted.
        </Text>
      ) : null}
    </View>
  );
}
