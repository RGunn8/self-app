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
      {/* Today is home: win the day and, with planning on, the day's plan. */}
      <NativeTabs.Trigger name="index" contentStyle={content}>
        <NativeTabs.Trigger.Icon sf="sun.max" md="wb_sunny" />
        <NativeTabs.Trigger.Label>Today</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="identities" contentStyle={content}>
        <NativeTabs.Trigger.Icon sf="person" md="person" />
        <NativeTabs.Trigger.Label>Identities</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="balance" contentStyle={content}>
        <NativeTabs.Trigger.Icon sf="scalemass" md="balance" />
        <NativeTabs.Trigger.Label>Balance</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="progress" contentStyle={content}>
        <NativeTabs.Trigger.Icon sf="chart.line.uptrend.xyaxis" md="trending_up" />
        <NativeTabs.Trigger.Label>Progress</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
