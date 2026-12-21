import '../../global.css';
import '@/shared/lib/nativewind';

import { Caprasimo_400Regular } from '@expo-google-fonts/caprasimo';
import { Figtree_400Regular, Figtree_600SemiBold, Figtree_700Bold, useFonts } from '@expo-google-fonts/figtree';
// Convex Auth's useConvexAuth reports the session stored on this phone, so a signed-in person gets
// their cached data without a connection. convex/react's version waits for the server to confirm.
import { ConvexAuthProvider, useAuthToken, useConvexAuth } from '@convex-dev/auth/react';
import * as Notifications from 'expo-notifications';
import { DarkTheme, DefaultTheme, type ErrorBoundaryProps, router, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { colorScheme } from 'nativewind';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { clearDeviceForSignOut } from '@/features/account/actions';
import { startToughWeekSync } from '@/features/days/notifications';
import { useDemo } from '@/features/account/demo';
import { secureTokenStorage } from '@/features/account/storage';
import { LogFAB } from '@/features/logging/components/LogFAB';
import { startPlanReminderSync } from '@/features/planning/reminders';
import { MomentCard } from '@/features/progress/components/MomentCard';
import { settingsRepo } from '@/features/settings/repo';
import { ErrorScreen } from '@/features/settings/screens/ErrorScreen';
import { scheduleWeeklyCheckin } from '@/features/week/notifications';
import { startWidgetSync } from '@/features/widgets/sync';
import { toast, Toast } from '@/shared/components/toast';
import { convex, setWriteErrorHandler } from '@/shared/db/client';
import { userIdOfToken } from '@/shared/db/offline';
import { seedDemo } from '@/shared/db/seed';
import { startDataSync, useData } from '@/shared/store/data';
import { radius, useTheme } from '@/shared/theme';

SplashScreen.preventAutoHideAsync();

setWriteErrorHandler((e) => {
  console.error('Write failed', e);
  toast('Couldn’t save that change');
});

/** Any screen that throws lands here instead of a blank app. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return <ErrorScreen title="Something went wrong" detail={error.message} onRetry={retry} />;
}

/** The Convex client and the signed-in session around the whole app. */
export default function RootLayout() {
  const setup = useMemo(() => {
    try {
      return { client: convex(), error: null };
    } catch (e) {
      return { client: null, error: e instanceof Error ? e.message : String(e) };
    }
  }, []);
  useEffect(() => {
    if (setup.error) SplashScreen.hideAsync();
  }, [setup.error]);

  if (!setup.client) return <ErrorScreen title="The app couldn’t start" detail={setup.error ?? ''} />;
  return (
    <ConvexAuthProvider client={setup.client} storage={secureTokenStorage}>
      <App />
    </ConvexAuthProvider>
  );
}

function App() {
  const [fontsLoaded] = useFonts({ Caprasimo_400Regular, Figtree_400Regular, Figtree_600SemiBold, Figtree_700Bold });
  const { isLoading: authLoading, isAuthenticated } = useConvexAuth();
  // Whose cached data to use; stable across the hourly token refresh.
  const owner = userIdOfToken(useAuthToken());
  const [attempt, setAttempt] = useState(0);
  const p = useTheme();
  const ready = useData((s) => s.ready);
  const syncError = useData((s) => s.error);
  const dbError = isAuthenticated && !ready ? syncError : null;
  const appearance = useData((s) => s.settings.appearance);
  const demoSeeding = useDemo((s) => s.status === 'starting');
  const insets = useSafeAreaInsets();

  // Drives the dark: variant and the CSS variables in global.css.
  useEffect(() => colorScheme.set(appearance), [appearance]);

  // Only a signed-in person has data. Signing out stops the sync and clears it from memory.
  useEffect(() => {
    if (!isAuthenticated) return;
    return startDataSync(owner);
  }, [isAuthenticated, owner, attempt]);

  // Their reminders shouldn't fire for whoever signs in next.
  const wasSignedIn = useRef(false);
  useEffect(() => {
    if (authLoading) return;
    if (wasSignedIn.current && !isAuthenticated) clearDeviceForSignOut();
    wasSignedIn.current = isAuthenticated;
  }, [authLoading, isAuthenticated]);

  const settled = fontsLoaded && !authLoading && (!isAuthenticated || ready);
  useEffect(() => {
    if (settled || dbError) SplashScreen.hideAsync();
  }, [settled, dbError]);

  // Reminders and the widget are built from the snapshot, so they wait for the first result.
  useEffect(() => {
    if (!ready) return;
    const stopReminders = startPlanReminderSync();
    const stopNudges = startToughWeekSync();
    const stopWidget = startWidgetSync();
    scheduleWeeklyCheckin().catch(() => {});
    return () => {
      stopReminders();
      stopNudges();
      stopWidget();
    };
  }, [ready]);

  // Dev convenience: `EXPO_PUBLIC_SEED_DEMO=1 npx expo start` loads Maya's demo data into an empty account.
  const seeded = useRef(false);
  useEffect(() => {
    if (!__DEV__ || process.env.EXPO_PUBLIC_SEED_DEMO !== '1' || !ready || seeded.current) return;
    seeded.current = true;
    if (settingsRepo.get().onboardedAt === null) {
      seedDemo().catch((e) => console.error('Seeding failed', e));
    }
  }, [ready]);

  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    const url = response?.notification.request.content.data?.url;
    if (ready && typeof url === 'string') router.push(url as never);
  }, [response, ready]);

  useEffect(() => {
    // Dev convenience for screenshots: `EXPO_PUBLIC_DEV_ROUTE=/settings npx expo start` opens that route at launch.
    const devRoute = process.env.EXPO_PUBLIC_DEV_ROUTE;
    if (__DEV__ && devRoute && fontsLoaded && ready) setTimeout(() => router.push(devRoute as never), 300);
  }, [fontsLoaded, ready]);

  if (dbError) {
    return (
      <ErrorScreen
        title="The app couldn’t start"
        detail={dbError}
        onRetry={() => {
          setAttempt((n) => n + 1);
        }}
      />
    );
  }
  if (!fontsLoaded || authLoading) return null;
  // Signed in, first snapshot still on its way: hold a blank page rather than flash empty screens.
  if (isAuthenticated && !ready && !demoSeeding) return <View className="flex-1 bg-bg" />;
  if (isAuthenticated && demoSeeding) {
    return (
      <View className="flex-1 items-center justify-center gap-4 bg-bg px-gutter">
        <ActivityIndicator color={p.textMuted} />
        <Text className="font-heading text-display-xs text-ink">Setting up Maya’s life…</Text>
        <Text className="text-center font-body text-body-md text-muted">A year of identities, runs, pages and wins to explore.</Text>
      </View>
    );
  }

  const navTheme = p.scheme === 'dark' ? DarkTheme : DefaultTheme;
  // Side insets: on iPhone Duo the status rail sits on one edge (an 84pt inset), so every screen
  // keeps its content clear of it. Elsewhere they're 0.
  const content = { backgroundColor: p.bg, paddingLeft: insets.left, paddingRight: insets.right };
  const sheet = {
    presentation: 'formSheet' as const,
    sheetGrabberVisible: true,
    sheetCornerRadius: radius.sheet,
    contentStyle: content,
  };

  return (
    <GestureHandlerRootView className="flex-1">
      <KeyboardProvider>
        <ThemeProvider value={{ ...navTheme, colors: { ...navTheme.colors, background: p.bg, card: p.bg, text: p.text } }}>
          <StatusBar style={p.scheme === 'dark' ? 'light' : 'dark'} />
          <View className="flex-1 bg-bg">
            <Stack screenOptions={{ headerShown: false, contentStyle: content }}>
              <Stack.Protected guard={isAuthenticated} redirectTo="/method">
                {/* Tabs inset their own content, so the system tab bar keeps its native placement. */}
                <Stack.Screen name="(tabs)" options={{ contentStyle: { backgroundColor: p.bg } }} />
                <Stack.Screen name="onboarding" options={{ gestureEnabled: false, animation: 'fade' }} />
                <Stack.Screen name="identity/create" options={{ presentation: 'modal' }} />
                <Stack.Screen name="identity/[id]/edit" options={{ presentation: 'modal' }} />
                <Stack.Screen name="identity/[id]/pause" options={{ ...sheet, sheetAllowedDetents: [0.75] }} />
                <Stack.Screen name="identity/[id]/actions" options={{ ...sheet, sheetAllowedDetents: 'fitToContents' }} />
                <Stack.Screen name="plan/index" />
                <Stack.Screen name="journal" />
                <Stack.Screen name="plan/[day]" options={{ presentation: 'fullScreenModal' }} />
                <Stack.Screen name="plan/voice/[day]" options={{ presentation: 'fullScreenModal' }} />
                <Stack.Screen name="plan/edit/[id]" options={{ ...sheet, sheetAllowedDetents: 'fitToContents' }} />
                <Stack.Screen name="goal-form" options={{ ...sheet, sheetAllowedDetents: [0.85, 0.95] }} />
                <Stack.Screen name="goal/[id]" />
                <Stack.Screen name="project-form" options={{ ...sheet, sheetAllowedDetents: [0.85, 0.95] }} />
                <Stack.Screen name="project/[id]" />
                <Stack.Screen name="task/[id]" options={{ ...sheet, sheetAllowedDetents: [0.85, 0.95] }} />
                <Stack.Screen name="tracker-form" options={{ ...sheet, sheetAllowedDetents: [0.85, 0.95] }} />
                <Stack.Screen name="plan/guide" options={{ ...sheet, sheetAllowedDetents: 'fitToContents' }} />
                <Stack.Screen name="plan/week/[weekStart]" options={{ presentation: 'modal' }} />
                <Stack.Screen name="metric-form" options={{ presentation: 'modal' }} />
                <Stack.Screen name="system-form" options={{ presentation: 'modal' }} />
                <Stack.Screen name="settings" options={{ presentation: 'modal' }} />
                <Stack.Screen name="week/[weekStart]" options={{ presentation: 'modal' }} />
                <Stack.Screen name="steps/[weekStart]" options={{ presentation: 'modal' }} />
                <Stack.Screen name="day/[day]/index" options={{ presentation: 'modal' }} />
                <Stack.Screen name="day/[day]/start" options={{ ...sheet, sheetAllowedDetents: [0.75, 0.95] }} />
                <Stack.Screen name="day/[day]/review" options={{ ...sheet, sheetAllowedDetents: [0.85, 0.95] }} />
                <Stack.Screen name="add" options={{ presentation: 'modal' }} />
                <Stack.Screen name="log" options={{ ...sheet, sheetAllowedDetents: [0.62, 0.92] }} />
                <Stack.Screen name="add-tracker" options={{ ...sheet, sheetAllowedDetents: [0.62, 0.92] }} />
                <Stack.Screen name="entry/[id]" options={{ ...sheet, sheetAllowedDetents: [0.7] }} />
                {/* Screens with default options, listed so the guard covers them too. */}
                <Stack.Screen name="history" />
                <Stack.Screen name="identity/[id]/index" />
                <Stack.Screen name="identity/[id]/journey" />
                <Stack.Screen name="metric/[id]/index" />
                <Stack.Screen name="metric/[id]/entries" />
                <Stack.Screen name="metric/[id]/calendar" />
                <Stack.Screen name="system/[id]" />
                <Stack.Screen name="about/method" options={{ presentation: 'modal' }} />
                <Stack.Screen name="paywall" options={{ presentation: 'modal' }} />
              </Stack.Protected>
              <Stack.Protected guard={!isAuthenticated} redirectTo="/">
                <Stack.Screen name="method" options={{ animation: 'fade' }} />
                <Stack.Screen name="sign-in" />
              </Stack.Protected>
            </Stack>
            {isAuthenticated ? <LogFAB /> : null}
            <Toast />
            {isAuthenticated ? <MomentCard /> : null}
          </View>
        </ThemeProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}
