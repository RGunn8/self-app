import { Text } from 'react-native';

import { LogCalendar } from '@/features/logging/components/LogCalendar';
import { NavHeader, Screen } from '@/shared/components/ui';

/** A month calendar of every day; pick a date to see what you did. */
export default function HistoryScreen() {
  return (
    <Screen header={<NavHeader />} bottomInset={80}>
      <Text className="font-heading text-display-lg text-ink">History</Text>
      <LogCalendar />
    </Screen>
  );
}
