import { Linking, View } from 'react-native';

import { restore } from '@/features/billing/purchases';
import { openPaywall, usePro } from '@/features/billing/views';
import { toast } from '@/shared/components/toast';
import { ListRow, Overline } from '@/shared/components/ui';
import { dayKey, fmt } from '@/shared/lib/dates';
import { useData } from '@/shared/store/data';

const MANAGE_URL = 'https://apps.apple.com/account/subscriptions';

/** Self Pro in Settings: what you have, managing it, and restoring a purchase. */
export function ProSection() {
  const pro = usePro();
  const e = useData((s) => s.entitlement);

  const status = (() => {
    if (e?.store === 'DEMO') return 'Included in the demo';
    if (e?.store === 'DEV') return 'On for everyone on this test deployment';
    if (!e?.expiresAt) return 'Active';
    const until = fmt.long(dayKey(e.expiresAt));
    return e.periodType === 'TRIAL' ? `Free trial · ends ${until}` : `Current period ends ${until}`;
  })();

  const onRestore = async () => {
    const back = await restore().catch(() => false);
    toast(back ? 'Self Pro restored' : 'No Self Pro purchase found for this Apple ID');
  };

  return (
    <View className="gap-2">
      <Overline>Self Pro</Overline>
      {pro ? (
        <>
          <ListRow title="You have Self Pro" sub={status} onPress={() => openPaywall('onboarding')} />
          {e?.store && e.store !== 'DEMO' && e.store !== 'DEV' ? <ListRow title="Manage subscription" sub="Change plan or cancel in your Apple ID settings" onPress={() => Linking.openURL(MANAGE_URL)} /> : null}
        </>
      ) : (
        <>
          <ListRow title="Get Self Pro" sub="Unlimited identities, win with trackers, suggested trackers, and what helps" onPress={() => openPaywall('onboarding')} />
          <ListRow title="Restore purchases" onPress={() => { onRestore().catch(() => {}); }} />
        </>
      )}
    </View>
  );
}
