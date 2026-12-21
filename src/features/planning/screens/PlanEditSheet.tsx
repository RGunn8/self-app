import { router, useLocalSearchParams } from 'expo-router';
import { Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { TimeChoice } from '@/features/planning/components/TimeChoice';
import { planItem } from '@/features/planning/domain';
import { offerRemindersOnce } from '@/features/planning/reminders';
import { plansRepo } from '@/features/planning/repo';
import { usePlanData } from '@/features/planning/views';
import { Button, Chip, Field, HeaderAction, ICON_STROKE, Pill, Row } from '@/shared/components/ui';
import { addDays, fmt, today } from '@/shared/lib/dates';
import { accentFor, useTheme } from '@/shared/theme';

/** Change when a plan happens, or decide it isn't for today. */
export default function PlanEditSheet() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const p = useTheme();
  const data = usePlanData();
  const plan = data.plans.find((x) => x.id === id);
  const item = plan ? planItem(plan, data) : null;
  const [time, setTime] = useState<string | null>(plan?.time ?? null);
  const [day, setDay] = useState(plan?.day ?? today());
  if (!plan || !item) return null;

  const t = today();
  // The next few days, plus the plan's own day when it sits outside them.
  const near = [t, addDays(t, 1), addDays(t, 2), addDays(t, 3)];
  const days = near.includes(plan.day) ? near : [plan.day, ...near].sort();
  const dayLabel = (d: string) => (d === t ? 'Today' : d === addDays(t, 1) ? 'Tomorrow' : d < t || d > near[3] ? fmt.dowShort(d) : fmt.dowShort(d).split(',')[0]);
  const who = item.identityIds.map((x) => data.identities.find((i) => i.id === x)).filter((i) => i !== undefined);
  const save = () => {
    if (time !== plan.time) plansRepo.setTime(plan.id, time);
    if (day !== plan.day) plansRepo.moveTo(plan.id, day);
    router.back();
    if (time !== null) offerRemindersOnce().catch(() => {});
  };

  return (
    <ScrollView contentContainerClassName="px-gutter pt-2 gap-5 pb-10">
      <Row className="-mx-2 h-header justify-between">
        <HeaderAction label="Cancel" onPress={() => router.back()} />
        <Text className="font-body-semibold text-label text-muted">{item.kind === 'system' ? 'System session' : 'Intention'}</Text>
        <HeaderAction label="Save" bold onPress={save} />
      </Row>
      <Text className="font-heading text-display-sm text-ink">{item.title}</Text>
      <Field label="Which day">
        <Row className="flex-wrap">
          {days.map((d) => (
            <Chip key={d} label={dayLabel(d)} selected={day === d} onPress={() => setDay(d)} />
          ))}
        </Row>
      </Field>
      <Field label="When">
        <TimeChoice value={time} onChange={setTime} />
      </Field>
      {who.length ? (
        <Field label="For who you want to be">
          <Row className="flex-wrap gap-1.5">
            {who.map((i) => {
              const acc = accentFor(p, i.accent);
              return <Pill key={i.id} label={i.name} bg={acc.tint} fg={acc.deep} />;
            })}
          </Row>
        </Field>
      ) : null}
      <View className="gap-2">
        {item.status !== 'skipped' ? (
          <Button
            kind="secondary"
            label={plan.day === t ? 'Not today' : 'Skip it'}
            onPress={() => {
              plansRepo.setStatus(plan.id, 'skipped');
              router.back();
            }}
          />
        ) : (
          <Button
            kind="secondary"
            label={plan.day === t ? 'Back on for today' : 'Back on'}
            onPress={() => {
              plansRepo.setStatus(plan.id, 'planned');
              router.back();
            }}
          />
        )}
        <Pressable
          onPress={() => {
            plansRepo.remove(plan.id);
            router.back();
          }}
          accessibilityRole="button"
          className="h-12 flex-row items-center justify-center gap-2 rounded-pill active:bg-chip">
          <Trash2 size={18} color={p.textMuted} strokeWidth={ICON_STROKE} />
          <Text className="font-body-bold text-[15px] leading-[18px] text-ink">Remove</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}
