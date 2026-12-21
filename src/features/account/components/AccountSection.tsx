import { useAuthActions } from '@convex-dev/auth/react';
import { api } from '@convex/_generated/api';
import { useQuery } from 'convex/react';
import { useState } from 'react';
import { ActivityIndicator, Alert } from 'react-native';

import { deleteAccount } from '@/features/account/actions';
import { confirmLeaveDemo } from '@/features/account/components/DemoBanner';
import { toast } from '@/shared/components/toast';
import { ListRow, RowBlock, RowGroup } from '@/shared/components/ui';
import { pendingBatches } from '@/shared/db/offline';
import { useData } from '@/shared/store/data';
import { useTheme } from '@/shared/theme';

/** Who's signed in, signing out, and deleting the account with everything in it. */
export function AccountSection() {
  const p = useTheme();
  const viewer = useQuery(api.users.viewer);
  const { signOut } = useAuthActions();
  const [deleting, setDeleting] = useState(false);
  // Billing runs through the App Store, so deleting the account doesn't stop it.
  const paidPro = useData((s) => s.entitlement?.active === true && s.entitlement.store !== 'DEMO' && s.entitlement.store !== 'DEV');

  const confirmSignOut = () =>
    Alert.alert(
      'Sign out?',
      pendingBatches().length > 0
        ? 'Some changes on this phone haven’t reached your account yet, and signing out now loses them. Connect to the internet first to keep them.'
        : 'Your data stays in your account. Sign back in any time, on any device.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Sign out', style: 'destructive', onPress: () => signOut().catch(() => toast('Couldn’t sign out')) },
      ],
    );

  const remove = async () => {
    setDeleting(true);
    try {
      await deleteAccount();
      // The session went with the account; this clears the token kept on the phone.
      await signOut().catch(() => {});
    } catch {
      setDeleting(false);
      toast('Couldn’t delete your account. Nothing more was removed.');
    }
  };

  const confirmDelete = () =>
    Alert.alert(
      'Delete your account?',
      'This permanently deletes your identities, history, plans and wins, and the account itself. It can’t be undone. Back up first if you might want them.' +
        (paidPro ? '\n\nYour Self Pro subscription isn’t cancelled by this. Cancel it in your Apple ID settings so you’re not charged again.' : ''),
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete everything', style: 'destructive', onPress: remove },
      ],
    );

  if (viewer?.isAnonymous) {
    return (
      <RowGroup title="Account">
        <ListRow title="Demo account" sub="Sample data that’s deleted when you leave, or after a week" />
        <ListRow title="Leave demo and make your own" onPress={() => confirmLeaveDemo(signOut)} />
      </RowGroup>
    );
  }

  return (
    <RowGroup title="Account">
      <ListRow title="Signed in as" sub={viewer?.email ?? '…'} />
      <ListRow title="Sign out" onPress={confirmSignOut} />
      <ListRow
        title="Delete account"
        sub="Removes your account and all its data"
        onPress={deleting ? undefined : confirmDelete}
        right={deleting ? <ActivityIndicator color={p.textMuted} /> : null}
      />
      {deleting ? <RowBlock help="Deleting… keep the app open.">{null}</RowBlock> : null}
    </RowGroup>
  );
}
