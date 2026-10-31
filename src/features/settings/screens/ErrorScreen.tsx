import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/shared/components/ui';

/**
 * Shown when the app can't start (no connection to the server, a bad build setting) or a screen
 * crashes. Data lives in the person's account, so nothing on screen here can lose it.
 */
export function ErrorScreen({ title, detail, onRetry }: { title: string; detail?: string; onRetry?: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View className="flex-1 justify-center gap-4 bg-bg px-gutter" style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <Text className="font-heading text-display-sm text-ink">{title}</Text>
      <Text className="font-body text-body-md text-muted">Your data is safe in your account. {onRetry ? 'Try again in a moment.' : ''}</Text>
      {detail ? (
        <Text selectable className="font-body text-caption text-muted">
          {detail}
        </Text>
      ) : null}
      {onRetry ? <Button label="Try again" onPress={onRetry} /> : null}
    </View>
  );
}
