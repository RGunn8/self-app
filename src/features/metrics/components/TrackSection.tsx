import { router } from 'expo-router';
import { Check, ChevronDown, ChevronUp } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { supportersOf } from '@/features/identities/views';
import { logEntry } from '@/features/logging/actions';
import type { Metric } from '@/features/metrics/model';
import { formatTracker, trackerKind, trackerStatus } from '@/features/metrics/trackers';
import { formatTime, planClaimingMetric } from '@/features/planning/domain';
import { usePlanData } from '@/features/planning/views';
import { HeaderAction, ICON_STROKE, Overline, Row } from '@/shared/components/ui';
import { today } from '@/shared/lib/dates';
import { pointsOf, useData } from '@/shared/store/data';
import { accentFor, useTheme } from '@/shared/theme';

export type TrackRow = {
  m: Metric;
  who: ReturnType<typeof supportersOf>;
  kind: ReturnType<typeof trackerKind>;
  status: ReturnType<typeof trackerStatus>;
};

/** Trackers that belong to a live identity, with today's status. */
export function useTrackRows(): TrackRow[] {
  const s = useData();
  const t = s.day;
  return useMemo(
    () =>
      s.metrics
        .map((m) => {
          const who = supportersOf(s, m.id);
          return { m, who, kind: trackerKind(m), status: trackerStatus(m, pointsOf(s, m.id), t) };
        })
        .filter((x) => x.who.length > 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [s.version, t],
  );
}

/** One compact tracker: name, where the period stands, and a one-tap log. */
export function TrackerLine({ row, showTime = true }: { row: TrackRow; showTime?: boolean }) {
  const p = useTheme();
  const { m, who, kind, status } = row;
  const color = accentFor(p, who[0]?.accent).base;
  const doneToday = kind === 'yesno' && status.loggedToday;
  const planning = useData((s) => s.settings.planningEnabled);
  const steps = useData((s) => s.steps);
  const data = usePlanData();
  const plan = planning && showTime ? planClaimingMetric(today(), m.id, data, steps) : null;
  const tapLog = () => {
    if (kind === 'yesno') {
      if (!status.loggedToday) logEntry(m, 1);
      return;
    }
    logEntry(m, m.defaultAmount);
  };
  const openTime = () => {
    if (plan) router.push({ pathname: '/plan/time/[id]', params: { id: plan.plan.id } });
    else router.push({ pathname: '/tracker-time/[id]', params: { id: m.id } });
  };
  return (
    <Row className="gap-3 bg-card px-4 py-2.5">
      <View className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
      <View className="min-w-0 flex-1 gap-0.5">
        <Pressable onPress={() => router.push({ pathname: '/metric/[id]', params: { id: m.id } })} accessibilityRole="button" accessibilityHint="Open this tracker">
          <Text numberOfLines={1} className="font-body-bold text-label text-ink">
            {m.name}
          </Text>
        </Pressable>
        <Row className="gap-1.5">
          {planning && showTime ? (
            <Pressable
              onPress={openTime}
              disabled={plan?.status === 'done'}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={`Change time for ${m.name}`}
              className="rounded-pill bg-chip px-2 py-[3px]">
              <Text className="font-body-semibold text-caption text-ink">{plan?.time ? formatTime(plan.time) : 'Anytime'}</Text>
            </Pressable>
          ) : null}
          <Text numberOfLines={1} className="flex-1 font-body text-caption text-muted">
            {status.loggedToday ? status.todayLine : status.line}
          </Text>
        </Row>
      </View>
      {doneToday ? (
        <View accessible accessibilityLabel="Done today" className="h-11 w-11 items-center justify-center rounded-full" style={{ backgroundColor: color }}>
          <Check size={18} color={p.onAccent} strokeWidth={ICON_STROKE} />
        </View>
      ) : (
        <Pressable
          onPress={tapLog}
          onLongPress={() => router.push({ pathname: '/log', params: { metricId: m.id } })}
          accessibilityRole="button"
          accessibilityLabel={kind === 'yesno' ? `Mark ${m.name} done today` : `Log ${m.name}`}
          accessibilityHint="Press and hold to choose how much"
          className="h-11 justify-center rounded-pill bg-chip px-3 active:bg-neutral-300">
          <Text className="font-body-bold text-caption text-ink">{kind === 'yesno' ? 'Done' : `+${formatTracker(m, m.defaultAmount)}`}</Text>
        </Pressable>
      )}
    </Row>
  );
}

/**
 * Today's Track section: still-open trackers first, already logged ones folded away.
 * Tap logs the usual amount; press and hold to choose how much.
 * When the day plan is on, pass hideMetricIds so trackers already on a plan stay with that plan.
 */
export function TrackSection({
  hideMetricIds,
  title = 'Track',
  identityId,
  showLog = true,
}: {
  hideMetricIds?: Set<string>;
  title?: string | null;
  identityId?: string;
  showLog?: boolean;
}) {
  const p = useTheme();
  const s = useData();
  const identities = s.identities.filter((i) => i.archivedAt === null && (!identityId || i.id === identityId));
  const [showLogged, setShowLogged] = useState(false);
  const rows = useTrackRows().filter((r) => !hideMetricIds?.has(r.m.id) && (!identityId || r.who[0]?.id === identityId));
  if (rows.length === 0) return null;

  const logged = rows.filter((r) => r.status.loggedToday);
  const open = rows.filter((r) => !r.status.loggedToday);
  const groups = identities
    .map((identity) => ({ identity, rows: open.filter((r) => r.who[0]?.id === identity.id) }))
    .filter((g) => g.rows.length > 0);

  return (
    <View className="gap-2">
      {title ? (
        <Row className="justify-between">
          <Row className="items-baseline gap-2">
            <Text className="font-heading text-display-xs text-ink">{title}</Text>
            <Text className="font-body-semibold text-caption text-muted">
              {open.length === 0 ? 'All logged today' : `${open.length} left today`}
            </Text>
          </Row>
          {showLog ? (
            <Row className="gap-3">
              <HeaderAction label="+ Log" onPress={() => router.push('/log')} />
              <HeaderAction label="History" onPress={() => router.push('/history')} />
            </Row>
          ) : null}
        </Row>
      ) : null}

      {groups.map(({ identity, rows: mine }) => (
        <View key={identity.id} className="gap-1.5">
          {identityId ? null : <Overline color={accentFor(p, identity.accent).deep}>{identity.name}</Overline>}
          <View className="gap-px overflow-hidden rounded-md bg-divider">
            {mine.map((row) => (
              <TrackerLine key={row.m.id} row={row} />
            ))}
          </View>
        </View>
      ))}

      {logged.length ? (
        <View className="gap-1.5">
          <Pressable
            onPress={() => setShowLogged((v) => !v)}
            accessibilityRole="button"
            accessibilityState={{ expanded: showLogged }}
            className="flex-row items-center justify-between py-1">
            <Text className="font-body-semibold text-label text-muted">
              {logged.length} logged today
            </Text>
            {showLogged ? <ChevronUp size={18} color={p.textMuted} strokeWidth={ICON_STROKE} /> : <ChevronDown size={18} color={p.textMuted} strokeWidth={ICON_STROKE} />}
          </Pressable>
          {showLogged ? (
            <View className="gap-px overflow-hidden rounded-md bg-divider">
              {logged.map((row) => (
                <TrackerLine key={row.m.id} row={row} />
              ))}
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
