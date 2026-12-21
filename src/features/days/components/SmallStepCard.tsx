import { router } from 'expo-router';
import { Text } from 'react-native';

import { slowStretch } from '@/features/days/domain';
import { useSteps } from '@/features/days/views';
import { Button, Card, Overline } from '@/shared/components/ui';
import { addDays, weekStart } from '@/shared/lib/dates';
import { useData } from '@/shared/store/data';
import { useTheme } from '@/shared/theme';

/** After a couple of slow days: no judgement, just an easy, small target to get moving again. */
export function SmallStepCard() {
  const p = useTheme();
  const t = useData((s) => s.day);
  const days = useData((s) => s.days);
  const { week } = useSteps(weekStart(t), 1);
  if (!slowStretch(days, t)) return null;
  const todayOpen = week.days.find((d) => d.day === t)?.status === 'none';
  // Plan the small step for today if it's still unplanned, otherwise for tomorrow.
  const day = todayOpen ? t : addDays(t, 1);
  return (
    <Card tint={p.accents.parent.tint} className="gap-3">
      <Overline color={p.accents.parent.deep}>A small step counts</Overline>
      <Text className="font-heading text-heading-card text-ink">Slow days happen.</Text>
      <Text className="font-body text-body-sm text-ink">
        One small step gets things moving again. Becoming someone isn’t a straight line; what counts is the next step.
      </Text>
      <Button
        kind="secondary"
        label={todayOpen ? 'Plan a small step for today' : 'Plan a small step for tomorrow'}
        onPress={() => router.push({ pathname: '/day/[day]/start', params: { day, easy: '1' } })}
      />
    </Card>
  );
}
