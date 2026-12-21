import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

import { metricsRepo } from '@/features/metrics/repo';
import type { TrackerKind } from '@/features/metrics/trackers';
import { Button, Chip, CountStepper, Field, HeaderAction, Input, KEYBOARD_OFFSET, KeyboardBar, Row, Segmented } from '@/shared/components/ui';
import { useData } from '@/shared/store/data';
import { accentFor, useTheme } from '@/shared/theme';

const KINDS: { key: TrackerKind; label: string }[] = [
  { key: 'number', label: 'Number' },
  { key: 'time', label: 'Time' },
  { key: 'money', label: 'Money' },
  { key: 'yesno', label: 'Yes / no' },
];

/**
 * A new tracker from Areas: what it is, how it's logged (a number, time, money, or yes/no for days
 * done), a weekly target, and the identities it counts for. Each log is a vote for those.
 * `identityId` preselects one.
 */
export default function TrackerFormSheet() {
  const { identityId } = useLocalSearchParams<{ identityId?: string }>();
  const p = useTheme();
  const identities = useData((s) => s.identities).filter((i) => i.archivedAt === null);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<TrackerKind>('number');
  const [unit, setUnit] = useState('');
  const [target, setTarget] = useState('');
  const [days, setDays] = useState(5);
  const [who, setWho] = useState<string[]>(identityId ? [identityId] : identities.length === 1 ? [identities[0].id] : []);

  const amount = Number(target.replace(',', '.'));
  const targetOk = kind === 'yesno' || (target.trim() !== '' && Number.isFinite(amount) && amount > 0);
  const ready = name.trim() !== '' && (kind !== 'number' || unit.trim() !== '') && targetOk && who.length > 0;
  const toggle = (id: string) => setWho((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  const save = () => {
    if (!ready) return;
    // Each kind is stored as an ordinary tracker: time in minutes, money in dollars, yes/no as days done.
    const shape =
      kind === 'yesno'
        ? { aggregation: 'count' as const, unit: 'days', target: days, defaultAmount: 1, step: 1 }
        : kind === 'time'
          ? { aggregation: 'total' as const, unit: 'min', target: Math.round(amount * 60), defaultAmount: 30, step: 5 }
          : kind === 'money'
            ? { aggregation: 'total' as const, unit: '$', target: amount, step: 1 }
            : { aggregation: 'total' as const, unit: unit.trim(), target: amount, step: 1 };
    const id = metricsRepo.create({ name, period: 'week', direction: 'atLeast', ...shape });
    for (const identity of who) metricsRepo.link(identity, id);
    router.back();
  };

  return (
    <View className="flex-1">
      <KeyboardAwareScrollView bottomOffset={KEYBOARD_OFFSET} keyboardShouldPersistTaps="handled" contentContainerClassName="px-gutter pt-2 gap-5 pb-16">
        <Row className="-mx-2 h-header justify-between">
          <HeaderAction label="Cancel" onPress={() => router.back()} />
          <HeaderAction label="Add" bold onPress={save} />
        </Row>
        <Text className="font-heading text-display-sm text-ink">New tracker</Text>
        <Field label="What do you want to track?">
          <Input value={name} onChangeText={setName} placeholder="Pages read" autoFocus />
        </Field>
        <Field label="Log it as">
          <Segmented options={KINDS} value={kind} onChange={setKind} accessibilityLabel="Log it as" />
        </Field>
        {kind === 'yesno' ? (
          <Field label="Days a week" help="Each day you mark it done counts once.">
            <CountStepper value={days} min={1} max={7} onChange={setDays} noun="days" />
          </Field>
        ) : (
          <Row className="items-start gap-3">
            {kind === 'number' ? (
              <View className="flex-1">
                <Field label="Unit">
                  <Input value={unit} onChangeText={setUnit} placeholder="pages" autoCapitalize="none" />
                </Field>
              </View>
            ) : null}
            <View className="flex-1">
              <Field label={kind === 'time' ? 'Hours a week' : kind === 'money' ? 'Dollars a week' : 'Weekly target'}>
                <Input value={target} onChangeText={setTarget} placeholder={kind === 'time' ? '5' : '100'} keyboardType="decimal-pad" />
              </Field>
            </View>
          </Row>
        )}
        {identities.length ? (
          <Field label="Counts as a vote for">
            <Row className="flex-wrap">
              {identities.map((i) => {
                const on = who.includes(i.id);
                const acc = accentFor(p, i.accent);
                return <Chip key={i.id} label={i.name} selected={on} tint={on ? acc.tint : undefined} fg={on ? acc.deep : undefined} onPress={() => toggle(i.id)} />;
              })}
            </Row>
          </Field>
        ) : null}
        <Button label="Add tracker" disabled={!ready} onPress={save} />
        <Text className="-mt-2 text-center font-body text-caption text-muted">New trackers show up on Today under Track, and in the Log sheet.</Text>
      </KeyboardAwareScrollView>
      <KeyboardBar />
    </View>
  );
}
