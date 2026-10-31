import { router } from 'expo-router';
import { Text } from 'react-native';

import { finishStrongText, weekOutlook } from '@/features/days/domain';
import { useRecord } from '@/features/days/views';
import { Button, Card, Overline } from '@/shared/components/ui';
import { addDays, weekStart } from '@/shared/lib/dates';
import { useData } from '@/shared/store/data';
import { useTheme } from '@/shared/theme';

/** On a tough week: no judgement, the honest math of how it can still end, and an easy next win. */
export function FinishStrongCard() {
  const p = useTheme();
  const t = useData((s) => s.day);
  const { week } = useRecord(weekStart(t), 1);
  const outlook = weekOutlook(week, t);
  const todayOpen = week.days.find((d) => d.day === t)?.status === 'none';
  if (!outlook.tough) return null;
  // Plan the small win for today if it's still unplanned, otherwise for tomorrow.
  const day = todayOpen ? t : addDays(t, 1);
  return (
    <Card tint={p.accents.parent.tint} className="gap-3">
      <Overline color={p.accents.parent.deep}>Finish strong</Overline>
      <Text className="font-heading text-heading-card text-ink">Tough week. It isn’t over.</Text>
      <Text className="font-body text-body-sm text-ink">
        {finishStrongText(outlook)} Hard weeks are part of becoming someone; what counts is showing up for the next day.
      </Text>
      {outlook.daysLeft > 0 ? (
        <Button
          kind="secondary"
          label={todayOpen ? 'Plan a small win for today' : 'Plan a small win for tomorrow'}
          onPress={() => router.push({ pathname: '/day/[day]/start', params: { day, easy: '1' } })}
        />
      ) : null}
    </Card>
  );
}
