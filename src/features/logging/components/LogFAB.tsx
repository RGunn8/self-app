import { router, useSegments } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ICON_STROKE } from '@/shared/components/ui';
import { today } from '@/shared/lib/dates';
import { useData } from '@/shared/store/data';
import { elevation, layout, space, useTheme } from '@/shared/theme';

const HIDE_FAB_ON = new Set(['onboarding', 'log', 'metric-form', 'add-tracker', 'create', 'edit', 'pause', 'system-form', 'settings', 'entry', 'week', 'plan', 'actions', 'history', 'calendar', 'day', 'wins', 'about', 'paywall', 'journal', 'tracker-form', 'align', 'systems']);

/** The floating plus: plan something for today. Reachable from everywhere except forms. */
export function LogFAB() {
  const p = useTheme();
  const insets = useSafeAreaInsets();
  const planning = useData((s) => s.settings.planningEnabled);
  const segments = useSegments() as string[];
  const inTabs = segments[0] === '(tabs)';
  // Today has the capture bar instead (the tabs' index route is just "(tabs)").
  const onToday = inTabs && (segments.length === 1 || segments[1] === 'index');
  if (!planning || onToday || segments.some((s) => HIDE_FAB_ON.has(s))) return null;
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/plan/[day]', params: { day: today() } })}
      accessibilityRole="button"
      accessibilityLabel="Add a plan"
      className="absolute h-fab w-fab items-center justify-center rounded-full bg-accent active:bg-accent-pressed"
      style={[{ right: layout.screenGutter + insets.right, bottom: insets.bottom + (inTabs ? layout.tabBarHeight + space.md : space.xl) }, elevation.lg]}>
      <Plus size={28} color={p.onAccent} strokeWidth={ICON_STROKE} />
    </Pressable>
  );
}
