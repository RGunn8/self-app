import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text } from 'react-native';

import { TimeChoice } from '@/features/planning/components/TimeChoice';
import { dayLayoutOf, planItem, planSlot, timeForSlot, timeSlots } from '@/features/planning/domain';
import { offerRemindersOnce } from '@/features/planning/reminders';
import { plansRepo } from '@/features/planning/repo';
import { usePlanData } from '@/features/planning/views';
import { Chip, Field, HeaderAction, Row } from '@/shared/components/ui';
import { useData } from '@/shared/store/data';

/** Change only when a plan happens, so it can move between the day’s sections. */
export default function PlanTimeSheet() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const data = usePlanData();
  const layout = dayLayoutOf(useData((s) => s.settings.dayLayout));
  const custom = useData((s) => s.settings.daySections ?? null);
  const plan = data.plans.find((x) => x.id === id);
  const item = plan ? planItem(plan, data) : null;
  const [time, setTime] = useState<string | null>(plan?.time ?? null);
  if (!plan || !item) return null;

  const slots = timeSlots(layout, custom);
  const slot = time === null ? (layout === 'custom' ? 'anytime' : 'Anytime') : planSlot(time, layout, custom);
  const save = () => {
    if (time !== plan.time) plansRepo.setTime(plan.id, time);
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
      <Text className="font-heading text-display-sm text-ink">{item.title}</Text>
      {slots.length ? (
        <Field label="Part of the day" help="This moves the plan into that section on Today.">
          <Row className="flex-wrap">
            {slots.map((s) => (
              <Chip key={s.key} label={s.label} selected={slot === s.key} onPress={() => setTime(timeForSlot(s, time, layout, custom))} />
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
