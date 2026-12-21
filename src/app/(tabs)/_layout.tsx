import { Redirect } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSettings } from '@/features/settings/useSettings';
import { useTheme } from '@/shared/theme';

// The system tab bar: iOS places it for each device, including the side rail on iPhone Duo.
export default function TabLayout() {
  const p = useTheme();
  const insets = useSafeAreaInsets();
  const onboarded = useSettings((s) => s.onboardedAt !== null);
  if (!onboarded) return <Redirect href="/onboarding" />;

  // Clear of the side rail on iPhone Duo; 0 elsewhere.
  const content = { backgroundColor: p.bg, paddingLeft: insets.left, paddingRight: insets.right };
  return (
    <NativeTabs
      tintColor={p.text}
      iconColor={p.textMuted}
      labelStyle={{ fontFamily: 'Figtree_600SemiBold', fontSize: 11 }}>
      {/* Today: what you planned and logged, grouped so the day is readable at a glance. */}
      <NativeTabs.Trigger name="index" contentStyle={content}>
        <NativeTabs.Trigger.Icon sf="house" md="home" />
        <NativeTabs.Trigger.Label>Today</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      {/* Align: intended vs actual, so drift is visible. */}
      <NativeTabs.Trigger name="align" contentStyle={content}>
        <NativeTabs.Trigger.Icon sf="chart.bar" md="bar_chart" />
        <NativeTabs.Trigger.Label>Align</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="systems" contentStyle={content}>
        <NativeTabs.Trigger.Icon sf="arrow.triangle.2.circlepath" md="sync" />
        <NativeTabs.Trigger.Label>Systems</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="identities" contentStyle={content}>
        <NativeTabs.Trigger.Icon sf="person.crop.circle" md="person" />
        <NativeTabs.Trigger.Label>Areas</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
