import { router } from 'expo-router';
import { Check, ChevronRight } from 'lucide-react-native';
import { useRef } from 'react';
import { type GestureResponderEvent, Pressable, Text, View } from 'react-native';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';

import { TrackerLine, useTrackRows } from '@/features/metrics/components/TrackSection';
import { completeIntention, moveToTomorrow, removePlan, reopenIntention, skipPlan } from '@/features/planning/actions';
import { SystemRunInline } from '@/features/systems/components/SystemRunInline';
import { useSystemMins } from '@/features/planning/budgetStore';
import { formatTime, metricIdsForPlan, type PlanItem } from '@/features/planning/domain';
import { formatMins } from '@/features/planning/mins';
import { ICON_STROKE, Row } from '@/shared/components/ui';
import { useData } from '@/shared/store/data';
import { accentFor, useTheme } from '@/shared/theme';

const TAP_SLOP = 8;

function SwipeAction({ label, onPress, strong }: { label: string; onPress: () => void; strong?: boolean }) {
  return (
    <Pressable onPress={onPress} className={strong ? 'h-full px-4 justify-center rounded-md bg-selected' : 'h-full px-4 justify-center rounded-md bg-chip'}>
      <Text className={strong ? 'font-body-semibold text-label text-on-selected' : 'font-body-semibold text-label text-ink'}>{label}</Text>
    </Pressable>
  );
}

/**
 * One plan. Intentions toggle done on the circle; today's system sessions run inline below the row.
 * Otherwise a session opens its system screen. Title opens plan edit. Swipe for Tomorrow, Not today, Remove.
 */
export function PlanRow({ item, embedded, next, showInlineRun }: { item: PlanItem; embedded?: boolean; next?: boolean; showInlineRun?: boolean }) {
  const p = useTheme();
  const identities = useData((s) => s.identities);
  const who = item.identityIds.map((id) => identities.find((i) => i.id === id)).filter((i) => i !== undefined);
  const acc = accentFor(p, who[0]?.accent);
  const systemMins = useSystemMins();
  const mins = item.kind === 'system' ? systemMins(item.plan.systemId) : null;
  const done = item.status === 'done';
  const skipped = item.status === 'skipped';

  // A swipe that starts on the circle must not complete the plan: only a still tap counts.
  const start = useRef({ x: 0, y: 0 });
  const moved = useRef(false);
  const onPressIn = (e: GestureResponderEvent) => {
    start.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
    moved.current = false;
  };
  const onPressOut = (e: GestureResponderEvent) => {
    moved.current = Math.hypot(e.nativeEvent.pageX - start.current.x, e.nativeEvent.pageY - start.current.y) > TAP_SLOP;
  };

  const toggle = () => {
    if (moved.current) return;
    if (item.kind === 'system' && showInlineRun) return;
    if (item.kind === 'system') return router.push({ pathname: '/system/[id]', params: { id: item.plan.systemId! } });
    if (done) return reopenIntention(item);
    completeIntention(item);
  };
  return (
    <ReanimatedSwipeable
      friction={2}
      rightThreshold={40}
      enabled={!done}
      renderRightActions={() => (
        <Row className="gap-1 pl-2">
          <SwipeAction label="Tomorrow" onPress={() => moveToTomorrow(item)} />
          {!skipped ? <SwipeAction label="Not today" onPress={() => skipPlan(item)} /> : null}
          <SwipeAction label="Remove" strong onPress={() => removePlan(item)} />
        </Row>
      )}>
      <Row
        className={embedded ? 'gap-3 px-4 py-3' : 'gap-3 rounded-md px-4 py-3'}
        style={[{ backgroundColor: next ? acc.tint : p.card }, skipped ? { opacity: 0.55 } : null]}>
        <Pressable
          onPress={toggle}
          onPressIn={onPressIn}
          onPressOut={onPressOut}
          hitSlop={8}
          accessibilityRole={item.kind === 'system' ? 'button' : 'checkbox'}
          accessibilityLabel={
            next
              ? `Next, ${item.title}`
              : item.kind === 'system' && showInlineRun
                ? `${item.title}, run checklist below`
                : item.kind === 'system'
                  ? `Open ${item.title}`
                  : item.title
          }
          accessibilityState={item.kind === 'system' ? undefined : { checked: done }}
          className="h-7 w-7 items-center justify-center rounded-full border-2"
          style={{ borderColor: done ? acc.base : acc.base, backgroundColor: done ? acc.base : 'transparent' }}>
          {done ? <Check size={16} color={p.onAccent} strokeWidth={ICON_STROKE} /> : null}
        </Pressable>
        <View className="flex-1 flex-row items-center gap-2">
          <View className="flex-1 gap-0.5">
            <Pressable
              onPress={() => router.push({ pathname: '/plan/edit/[id]', params: { id: item.plan.id } })}
              disabled={done}
              accessibilityRole="button"
              accessibilityHint="Change day or skip">
              <Text className={done ? 'font-body-bold text-[15px] text-muted line-through' : 'font-body-bold text-[15px] text-ink'}>{item.title}</Text>
            </Pressable>
            <Row className="gap-1.5">
              {next ? (
                <Text className="font-body-semibold text-caption" style={{ color: acc.deep }}>
                  Next
                </Text>
              ) : null}
              <Pressable
                onPress={() => router.push({ pathname: '/plan/time/[id]', params: { id: item.plan.id } })}
                disabled={done}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={`Change time for ${item.title}`}
                className="rounded-pill bg-chip px-2 py-[3px]">
                <Text className="font-body-semibold text-caption text-ink">{item.time ? formatTime(item.time) : 'Anytime'}</Text>
              </Pressable>
              {who.length ? (
                <Text numberOfLines={1} className="flex-1 font-body text-caption text-muted">
                  {who.map((i) => i.name).join(' · ')}
                </Text>
              ) : null}
            </Row>
          </View>
          {mins ? (
            <View className="rounded-pill bg-chip px-2 py-[3px]">
              <Text className="font-body-semibold text-caption text-muted">{formatMins(mins)}</Text>
            </View>
          ) : null}
          {item.kind === 'system' && !done && !showInlineRun ? (
            <Pressable
              onPress={() => router.push({ pathname: '/system/[id]', params: { id: item.plan.systemId! } })}
              accessibilityRole="button"
              accessibilityLabel={`Open ${item.title}`}>
              <ChevronRight size={18} color={p.textMuted} strokeWidth={ICON_STROKE} />
            </Pressable>
          ) : null}
        </View>
      </Row>
    </ReanimatedSwipeable>
  );
}

/** A plan, with inline system run and/or the trackers it logs on the same card. */
export function PlanBlock({ item, next }: { item: PlanItem; next?: boolean }) {
  const steps = useData((s) => s.steps);
  const rows = useTrackRows();
  const ids = metricIdsForPlan(item, steps);
  const attached = item.status === 'skipped' ? [] : ids.map((id) => rows.find((r) => r.m.id === id)).filter((r) => r !== undefined);
  const dayKey = useData((s) => s.day);
  const systemId = item.kind === 'system' ? item.plan.systemId : null;
  const showInlineRun =
    !!systemId && item.kind === 'system' && item.plan.day === dayKey && item.status === 'planned' && item.identityIds.length > 0;
  const wrapped = showInlineRun || attached.length > 0;
  if (!wrapped) return <PlanRow item={item} next={next} />;
  return (
    <View className="gap-px overflow-hidden rounded-md bg-divider">
      <PlanRow item={item} embedded next={next} showInlineRun={showInlineRun} />
      {showInlineRun && systemId ? (
        <SystemRunInline systemId={systemId} day={item.plan.day} identityIds={item.identityIds} />
      ) : null}
      {attached.map((row) => (
        <TrackerLine key={row.m.id} row={row} showTime={false} />
      ))}
    </View>
  );
}
