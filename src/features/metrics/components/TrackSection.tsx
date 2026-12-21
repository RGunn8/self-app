import { router } from 'expo-router';
import { Check } from 'lucide-react-native';
import { Pressable, Text, View } from 'react-native';

import { supportersOf } from '@/features/identities/views';
import { logEntry } from '@/features/logging/actions';
import { formatTracker, lastSevenDays, minimumLine, trackerKind, trackerStatus } from '@/features/metrics/trackers';
import { HeaderAction, ICON_STROKE, Row } from '@/shared/components/ui';
import { pointsOf, useData } from '@/shared/store/data';
import { accentFor, useTheme } from '@/shared/theme';

/**
 * Today's Track section: tap logs the usual amount, press and hold to choose how much.
 * Each row shows the minimum that still counts and a week of dots.
 */
export function TrackSection() {
  const p = useTheme();
  const s = useData();
  const t = s.day;
  const rows = s.metrics
    .map((m) => {
      const who = supportersOf(s, m.id);
      const points = pointsOf(s, m.id);
      return { m, who, kind: trackerKind(m), status: trackerStatus(m, points, t), week: lastSevenDays(m, points, t) };
    })
    .filter((x) => x.who.length > 0);
  if (rows.length === 0) return null;
  const logged = rows.filter((r) => r.status.loggedToday).length;

  return (
    <View className="gap-2">
      <Row className="justify-between">
        <Row className="items-baseline gap-2">
          <Text className="font-heading text-display-xs text-ink">Track</Text>
          <Text className="font-body-semibold text-caption text-muted">
            {logged} of {rows.length} logged today
          </Text>
        </Row>
        <HeaderAction label="+ Log" onPress={() => router.push('/log')} />
      </Row>
      <View className="gap-px overflow-hidden rounded-md bg-divider">
        {rows.map(({ m, who, kind, status, week }) => {
          const color = accentFor(p, who[0]?.accent).base;
          const doneToday = kind === 'yesno' && status.loggedToday;
          const tapLog = () => {
            if (kind === 'yesno') {
              if (!status.loggedToday) logEntry(m, 1);
              return;
            }
            logEntry(m, m.defaultAmount);
          };
          return (
            <Row key={m.id} className="gap-3 bg-card px-4 py-3">
              <View className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
              <Pressable onPress={() => router.push({ pathname: '/metric/[id]', params: { id: m.id } })} accessibilityRole="button" accessibilityHint="Open this tracker" className="flex-1 gap-1">
                <Row className="justify-between gap-2">
                  <Text numberOfLines={1} className="flex-1 font-body-bold text-[15px] text-ink">
                    {m.name}
                  </Text>
                  <Text className="font-body-semibold text-caption text-ink">{status.line}</Text>
                </Row>
                <Text numberOfLines={1} className="font-body text-caption text-muted">
                  {minimumLine(m)}
                </Text>
                <Row className="gap-1 pt-0.5">
                  {week.map((d) => (
                    <View
                      key={d.day}
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: d.value > 0 ? color : p.chip }}
                      accessibilityLabel={`${d.day}: ${d.value > 0 ? 'logged' : 'nothing'}`}
                    />
                  ))}
                </Row>
              </Pressable>
              {doneToday ? (
                <View accessible accessibilityLabel="Done today" className="h-9 w-9 items-center justify-center rounded-full" style={{ backgroundColor: color }}>
                  <Check size={18} color={p.onAccent} strokeWidth={ICON_STROKE} />
                </View>
              ) : (
                <Pressable
                  onPress={tapLog}
                  onLongPress={() => router.push({ pathname: '/log', params: { metricId: m.id } })}
                  accessibilityRole="button"
                  accessibilityLabel={kind === 'yesno' ? `Mark ${m.name} done today` : `Log ${m.name}`}
                  accessibilityHint="Press and hold to choose how much"
                  className="h-9 justify-center rounded-pill bg-chip px-3 active:bg-neutral-300">
                  <Text className="font-body-bold text-[13px] text-ink">{kind === 'yesno' ? 'Done' : `+${formatTracker(m, m.defaultAmount)}`}</Text>
                </Pressable>
              )}
            </Row>
          );
        })}
      </View>
    </View>
  );
}
