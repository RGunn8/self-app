import { Text } from 'react-native';

import { LogCalendar } from '@/features/logging/components/LogCalendar';
import { NavHeader, Screen } from '@/shared/components/ui';

/** Everything logged across identities as a calendar; pick a day to see what was logged. */
export default function HistoryScreen() {
  return (
    <Screen header={<NavHeader />} bottomInset={80}>
      <Text className="font-heading text-display-lg text-ink">History</Text>
      <LogCalendar />
    </Screen>
  );
}
