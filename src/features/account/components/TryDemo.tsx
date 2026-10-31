import { useAuthActions } from '@convex-dev/auth/react';
import { useState } from 'react';
import { ActivityIndicator, Pressable, Text } from 'react-native';

import { startDemo } from '@/features/account/demo';
import { toast } from '@/shared/components/toast';
import { useTheme } from '@/shared/theme';

/** "Just looking?" Start a private demo with sample data, no account needed. */
export function TryDemo() {
  const p = useTheme();
  const { signIn } = useAuthActions();
  const [busy, setBusy] = useState(false);
  const start = () => {
    setBusy(true);
    startDemo(signIn)
      .catch(() => toast('Couldn’t start the demo. Check your connection.'))
      .finally(() => setBusy(false));
  };
  return (
    <Pressable onPress={start} disabled={busy} accessibilityRole="button" className="flex-row items-center justify-center gap-2 py-3">
      {busy ? <ActivityIndicator color={p.textMuted} /> : null}
      <Text className="font-body text-body-sm text-muted">
        Just looking? <Text className="font-body-bold text-accent-text">Try the demo</Text>
      </Text>
    </Pressable>
  );
}
