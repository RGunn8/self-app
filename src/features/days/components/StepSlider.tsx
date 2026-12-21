import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { type AccessibilityActionEvent, type LayoutChangeEvent, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

import { formatSteps, stepsLabel } from '@/features/days/domain';
import { MAX_STEPS } from '@/features/days/model';
import { Row } from '@/shared/components/ui';
import { useTheme } from '@/shared/theme';

const STOPS = Array.from({ length: MAX_STEPS + 1 }, (_, i) => i);

/**
 * Steps forward, 0 to 10: drag or tap the track. Whole steps only, with a tick on each, and
 * swipe up or down with VoiceOver. `compact` is the smaller one used for each identity.
 */
export function StepSlider({ value, onChange, color, compact, label }: { value: number; onChange: (n: number) => void; color?: string; compact?: boolean; label?: string }) {
  const p = useTheme();
  const [width, setWidth] = useState(0);
  const thumb = compact ? 22 : 30;
  const fill = color ?? p.accent;
  const usable = Math.max(1, width - thumb);
  const left = (value / MAX_STEPS) * usable;

  const set = (n: number) => {
    const next = Math.max(0, Math.min(MAX_STEPS, n));
    if (next === value) return;
    Haptics.selectionAsync().catch(() => {});
    onChange(next);
  };
  const at = (x: number) => set(Math.round(((x - thumb / 2) / usable) * MAX_STEPS));

  // Horizontal drags move it; a vertical one is left to the scroll view around it.
  const drag = Gesture.Pan()
    .runOnJS(true)
    .activeOffsetX([-4, 4])
    .failOffsetY([-12, 12])
    .onStart((e) => at(e.x))
    .onUpdate((e) => at(e.x));
  const tap = Gesture.Tap()
    .runOnJS(true)
    .onEnd((e) => at(e.x));

  const onAction = (e: AccessibilityActionEvent) => {
    if (e.nativeEvent.actionName === 'increment') set(value + 1);
    if (e.nativeEvent.actionName === 'decrement') set(value - 1);
  };

  return (
    <View className={compact ? 'gap-1' : 'gap-2'}>
      {!compact ? (
        <Row className="items-baseline gap-3">
          <Text className="font-heading text-metric-xl text-ink">{value}</Text>
          <Text className="flex-1 font-body-semibold text-body-md text-muted">{stepsLabel(value)}</Text>
        </Row>
      ) : null}
      <GestureDetector gesture={Gesture.Race(drag, tap)}>
        <View
          onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={label ?? 'Steps forward'}
          accessibilityValue={{ min: 0, max: MAX_STEPS, now: value, text: `${formatSteps(value)}, ${stepsLabel(value)}` }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={onAction}
          className="justify-center"
          style={{ height: thumb + 14 }}>
          <View className="rounded-full bg-chip" style={{ height: compact ? 6 : 8, marginHorizontal: thumb / 2 }}>
            <View className="h-full rounded-full" style={{ width: left, backgroundColor: fill }} />
          </View>
          {/* One stop per step, so the scale reads as steps rather than a percentage. */}
          <View className="absolute flex-row justify-between" style={{ left: thumb / 2 - 2, right: thumb / 2 - 2 }} pointerEvents="none">
            {STOPS.map((n) => (
              <View key={n} className="h-1 w-1 rounded-full" style={{ backgroundColor: n <= value ? p.onAccent : p.neutral[400], opacity: n === 0 || n === MAX_STEPS ? 0 : 0.8 }} />
            ))}
          </View>
          <View
            pointerEvents="none"
            className="absolute items-center justify-center rounded-full border-[3px] bg-card"
            style={{ left, width: thumb, height: thumb, borderColor: fill }}>
            {compact ? null : <Text className="font-body-bold text-caption text-ink">{value}</Text>}
          </View>
        </View>
      </GestureDetector>
      {!compact ? (
        <Row className="justify-between">
          <Text className="font-body text-caption text-muted">Rest day</Text>
          <Text className="font-body text-caption text-muted">A leap forward</Text>
        </Row>
      ) : null}
    </View>
  );
}
