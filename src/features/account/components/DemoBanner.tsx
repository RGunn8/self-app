import { useAuthActions } from '@convex-dev/auth/react';
import { api } from '@convex/_generated/api';
import { useQuery } from 'convex/react';
import { Alert, Text } from 'react-native';

import { leaveDemo } from '@/features/account/demo';
import { toast } from '@/shared/components/toast';
import { HeaderAction, Row } from '@/shared/components/ui';

export function confirmLeaveDemo(signOut: () => Promise<void>) {
  Alert.alert('Leave the demo?', 'Maya’s sample data is deleted. You can make your own account next. Nothing from the demo carries over.', [
    { text: 'Stay', style: 'cancel' },
    { text: 'Leave demo', style: 'destructive', onPress: () => leaveDemo(signOut).catch(() => toast('Couldn’t leave the demo. Try again.')) },
  ]);
}

/** A quiet reminder that this is sample data, with the way out. Only in demo accounts. */
export function DemoBanner() {
  const viewer = useQuery(api.users.viewer);
  const { signOut } = useAuthActions();
  if (!viewer?.isAnonymous) return null;
  return (
    <Row className="mb-3 justify-between rounded-md bg-chip px-4 py-2.5">
      <Text className="flex-1 font-body-semibold text-label text-ink">You’re exploring Maya’s demo</Text>
      <HeaderAction label="Make your own" onPress={() => confirmLeaveDemo(signOut)} />
    </Row>
  );
}
