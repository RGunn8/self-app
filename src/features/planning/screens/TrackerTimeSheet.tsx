import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text } from 'react-native';

import { supportersOf } from '@/features/identities/views';
import { TimeChoice } from '@/features/planning/components/TimeChoice';
import { dayLayoutOf, planClaimingMetric, planSlot, timeForSlot, timeSlots } from '@/features/planning/domain';
import { offerRemindersOnce } from '@/features/planning/reminders';
import { plansRepo } from '@/features/planning/repo';
import { usePlanData } from '@/features/planning/views';
import { Chip, Field, HeaderAction, Row } from '@/shared/components/ui';
import { today } from '@/shared/lib/dates';
import { useData } from '@/shared/store/data';

/** Give a leftover tracker a time, so it can sit in a part of the day. */
export default function TrackerTimeSheet() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const data = usePlanData();
  const s = useData();
  const layout = dayLayoutOf(s.settings.dayLayout);
  const custom = s.settings.daySections ?? null;
  const metric = s.metrics.find((m) => m.id === id);
  const t = today();
  const existing = metric ? planClaimingMetric(t, metric.id, data, s.steps) : null;
  const [time, setTime] = useState<string | null>(existing?.time ?? null);
  if (!metric) return null;

  const slots = timeSlots(layout, custom);
  const slot = time === null ? (layout === 'custom' ? 'anytime' : 'Anytime') : planSlot(time, layout, custom);
  const save = () => {
    if (existing) {
      if (time !== existing.time) plansRepo.setTime(existing.plan.id, time);
    } else {
      const identityId = supportersOf(s, metric.id)[0]?.id;
      if (!identityId) return;
      plansRepo.addIntention({ day: t, time, identityId, title: metric.name, metricId: metric.id, amount: metric.defaultAmount });
    }
    router.back();
    if (time !== null) offerRemindersOnce().catch(() => {});
  };

  return (
    <ScrollView contentContainerClassName="px-gutter pt-2 gap-5 pb-10">
      <Row className="-mx-2 h-header justify-between">
        <HeaderAction label="Cancel" onPress={() => router.back()} />
        <Text className="font-body-semibold text-label text-muted">When</Text>
        <HeaderAction label="Save" bold onPress={save} />
      </Row>
      <Text className="font-heading text-display-sm text-ink">{metric.name}</Text>
      {slots.length ? (
        <Field label="Part of the day" help="This moves the tracker into that section on Today.">
          <Row className="flex-wrap">
            {slots.map((x) => (
              <Chip key={x.key} label={x.label} selected={slot === x.key} onPress={() => setTime(timeForSlot(x, time, layout, custom))} />
            ))}
          </Row>
        </Field>
      ) : null}
      <Field label="Time">
        <TimeChoice value={time} onChange={setTime} />
      </Field>
    </ScrollView>
  );
}
