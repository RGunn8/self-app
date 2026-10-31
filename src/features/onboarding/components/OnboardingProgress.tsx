import { useEffect } from 'react';
import { Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { Row } from '@/shared/components/ui';
import { useTheme } from '@/shared/theme';

const STEPS = ['welcome', 'who', 'suggestions', 'checkin', 'planning', 'day'] as const;
export type OnboardingStep = (typeof STEPS)[number];

// What the last screen showed, so the next one grows the bar on from there instead of from zero.
let lastShown = 0;

/** "Step 2 of 6" with a bar that fills as onboarding moves forward. */
export function OnboardingProgress({ step }: { step: OnboardingStep }) {
  const p = useTheme();
  const index = STEPS.indexOf(step);
  const target = (index + 1) / STEPS.length;
  const fill = useSharedValue(lastShown);
  useEffect(() => {
    fill.value = withTiming(target, { duration: 450 });
    lastShown = target;
  }, [fill, target]);
  // Reanimated views take inline styles (NativeWind doesn't map them).
  const bar = useAnimatedStyle(() => ({ width: `${fill.value * 100}%` }));

  return (
    <Row
      className="gap-3"
      accessibilityRole="progressbar"
      accessibilityLabel="Setup progress"
      accessibilityValue={{ min: 0, max: STEPS.length, now: index + 1, text: `Step ${index + 1} of ${STEPS.length}` }}>
      <View className="h-1.5 flex-1 overflow-hidden rounded-pill bg-chip">
        <Animated.View style={[{ height: '100%', borderRadius: 999, backgroundColor: p.accent }, bar]} />
      </View>
      <Text className="font-body-semibold text-caption text-muted">
        {index + 1} of {STEPS.length}
      </Text>
    </Row>
  );
}
