import { router, useLocalSearchParams } from 'expo-router';
import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

import { useCreateDraft } from '@/features/identities/createDraft';
import { AGG_LABEL } from '@/features/metrics/components/MetricCard';
import type { Aggregation, Direction, Period, Weight } from '@/features/metrics/model';
import { metricsRepo } from '@/features/metrics/repo';
import { trackerKind, type TrackerKind } from '@/features/metrics/trackers';
import {
  Button,
  Chip,
  CountStepper,
  Field,
  HeaderAction,
  ICON_STROKE,
  Input,
  KEYBOARD_OFFSET,
  KeyboardBar,
  Note,
  Row,
  Segmented,
} from '@/shared/components/ui';
import { useData } from '@/shared/store/data';
import { accentFor, useTheme } from '@/shared/theme';

const KINDS: { key: TrackerKind; label: string }[] = [
  { key: 'number', label: 'Number' },
  { key: 'time', label: 'Time' },
  { key: 'money', label: 'Money' },
  { key: 'yesno', label: 'Yes / no' },
];

const AGG_HELP: Record<Aggregation, string> = {
  total: 'Adds up everything in the period, like miles per week.',
  average: 'The typical value per entry, like hours of sleep a night.',
  count: 'How many times you logged it, like runs per week.',
  max: 'The biggest single entry in the period, like your longest run.',
  min: 'The smallest single entry in the period.',
};

type Params = { kind?: 'create' | 'add' | 'edit'; identityId?: string; metricId?: string };

const periodNoun = (p: Period) => (p === 'day' ? 'day' : p === 'week' ? 'week' : 'month');
const formatTargetInput = (v: number) => String(Math.round(v * 100) / 100);

/**
 * One tracker form for every context: standalone creation, adding to an identity,
 * adding during identity creation (`kind=create`), and editing (`kind=edit`).
 */
export default function TrackerFormSheet() {
  const { kind: mode, identityId, metricId } = useLocalSearchParams<Params>();
  const p = useTheme();
  const s = useData();
  const draftName = useCreateDraft((d) => d.name);

  const isEdit = mode === 'edit';
  const isDraft = mode === 'create';
  const existing = isEdit ? s.metrics.find((m) => m.id === metricId) : undefined;
  const link = isEdit && identityId ? s.links.find((l) => l.metricId === metricId && l.identityId === identityId) : undefined;
  const identities = s.identities.filter((i) => i.archivedAt === null);
  const identity = identityId ? s.identities.find((i) => i.id === identityId) : undefined;
  const forName = isDraft ? draftName.trim() || 'this identity' : (identity?.name ?? 'this identity');
  const sharedCount = existing ? new Set(s.links.filter((l) => l.metricId === existing.id).map((l) => l.identityId)).size : 0;

  const initialKind: TrackerKind = existing ? trackerKind(existing) : 'number';
  const [name, setName] = useState(existing?.name ?? '');
  const [kind, setKind] = useState<TrackerKind>(initialKind);
  const [unit, setUnit] = useState(existing && initialKind === 'number' ? existing.unit : '');
  const [target, setTarget] = useState(() => {
    if (!existing || initialKind === 'yesno') return '';
    return formatTargetInput(initialKind === 'time' ? existing.target / 60 : existing.target);
  });
  const [days, setDays] = useState(existing && initialKind === 'yesno' ? Math.max(1, Math.round(existing.target)) : 5);
  const [period, setPeriod] = useState<Period>(existing?.period ?? 'week');
  const [direction, setDirection] = useState<Direction>(existing?.direction ?? 'atLeast');
  const [aggregation, setAggregation] = useState<Aggregation>(existing?.aggregation ?? 'total');
  const [weight, setWeight] = useState<Weight>(link?.weight ?? 2);
  const [who, setWho] = useState<string[]>(identityId ? [identityId] : identities.length === 1 ? [identities[0].id] : []);

  const hasAdvanced = existing ? existing.period !== 'week' || existing.direction === 'atMost' || (initialKind === 'number' && existing.aggregation !== 'total') : false;
  const [showMore, setShowMore] = useState(hasAdvanced);

  const amount = Number(target.replace(',', '.'));
  const targetOk = kind === 'yesno' || (target.trim() !== '' && Number.isFinite(amount) && amount > 0);
  const needsWho = !isEdit && !isDraft;
  const ready = name.trim() !== '' && (kind !== 'number' || unit.trim() !== '') && targetOk && (!needsWho || who.length > 0);
  const toggleWho = (id: string) => setWho((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  const onKindChange = (next: TrackerKind) => {
    setKind(next);
    if (next === 'yesno') setAggregation('count');
    else if (next === 'time' || next === 'money') setAggregation('total');
  };

  const save = () => {
    if (!ready) return;
    const shape =
      kind === 'yesno'
        ? { aggregation: 'count' as const, unit: 'days', target: days, defaultAmount: 1, step: 1 }
        : kind === 'time'
          ? { aggregation: 'total' as const, unit: 'min', target: Math.round(amount * 60), defaultAmount: existing?.defaultAmount ?? 30, step: existing?.step ?? 5 }
          : kind === 'money'
            ? { aggregation: 'total' as const, unit: '$', target: amount, defaultAmount: existing?.defaultAmount, step: existing?.step ?? 1 }
            : { aggregation, unit: unit.trim(), target: amount, defaultAmount: existing?.defaultAmount, step: existing?.step ?? 1 };

    const input = { name: name.trim(), period, direction, source: 'manual' as const, ...shape };

    if (isDraft) {
      useCreateDraft.getState().addMetric({ ...input, tempId: `${Date.now()}`, weight });
    } else if (isEdit && existing) {
      metricsRepo.update(existing.id, input);
      if (identityId) metricsRepo.setWeight(identityId, existing.id, weight);
    } else {
      const id = metricsRepo.create(input);
      for (const idOf of who) metricsRepo.link(idOf, id, idOf === identityId ? weight : 2);
    }
    router.back();
  };

  const remove = () =>
    Alert.alert(`Remove from ${forName}?`, 'Removing keeps the tracker and its history.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          metricsRepo.unlink(identityId!, existing!.id);
          router.dismissTo(`/identity/${identityId}`);
        },
      },
    ]);

  const maxDays = period === 'day' ? 1 : period === 'week' ? 7 : 31;
  const targetLabel =
    kind === 'time'
      ? `Hours a ${periodNoun(period)}`
      : kind === 'money'
        ? `Dollars a ${periodNoun(period)}`
        : direction === 'atMost'
          ? `${period === 'day' ? 'Daily' : period === 'week' ? 'Weekly' : 'Monthly'} limit`
          : `${period === 'day' ? 'Daily' : period === 'week' ? 'Weekly' : 'Monthly'} target`;

  return (
    <View className="flex-1">
      <KeyboardAwareScrollView bottomOffset={KEYBOARD_OFFSET} keyboardShouldPersistTaps="handled" contentContainerClassName="px-gutter pt-2 gap-5 pb-16">
        <Row className="-mx-2 h-header justify-between">
          <HeaderAction label="Cancel" onPress={() => router.back()} />
          <HeaderAction label={isEdit ? 'Save' : 'Add'} bold onPress={save} />
        </Row>

        <Text className="font-heading text-display-sm text-ink">{isEdit ? `Edit ${existing?.name ?? 'tracker'}` : 'New tracker'}</Text>

        {isEdit && sharedCount > 1 ? (
          <Note>Shared tracker · supports {sharedCount} identities. Changes to how it’s measured apply everywhere.</Note>
        ) : null}

        <Field label="What do you want to track?">
          <Input value={name} onChangeText={setName} placeholder="Pages read" autoFocus={!isEdit} />
        </Field>

        <Field label="Log it as">
          <Segmented options={KINDS} value={kind} onChange={onKindChange} accessibilityLabel="Log it as" />
        </Field>

        {kind === 'yesno' ? (
          <Field label={`Days a ${periodNoun(period)}`} help="Each day you mark it done counts once.">
            <CountStepper value={Math.min(days, maxDays)} min={1} max={maxDays} onChange={setDays} noun="days" />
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
              <Field label={targetLabel}>
                <Input value={target} onChangeText={(t) => setTarget(t.replace(',', '.'))} placeholder={kind === 'time' ? '5' : '100'} keyboardType="decimal-pad" />
              </Field>
            </View>
          </Row>
        )}

        {needsWho && identities.length ? (
          <Field label="Counts as a vote for">
            <Row className="flex-wrap">
              {identities.map((i) => {
                const on = who.includes(i.id);
                const acc = accentFor(p, i.accent);
                return <Chip key={i.id} label={i.name} selected={on} tint={on ? acc.tint : undefined} fg={on ? acc.deep : undefined} onPress={() => toggleWho(i.id)} />;
              })}
            </Row>
          </Field>
        ) : null}

        <Pressable
          onPress={() => setShowMore((v) => !v)}
          accessibilityRole="button"
          className="flex-row items-center justify-between py-1">
          <Text className="font-body-semibold text-label text-muted">More options</Text>
          {showMore ? <ChevronUp size={18} color={p.textMuted} strokeWidth={ICON_STROKE} /> : <ChevronDown size={18} color={p.textMuted} strokeWidth={ICON_STROKE} />}
        </Pressable>

        {showMore ? (
          <View className="gap-5">
            <Field label="Time period">
              <Segmented
                options={[
                  { key: 'day', label: 'Daily' },
                  { key: 'week', label: 'Weekly' },
                  { key: 'month', label: 'Monthly' },
                ]}
                value={period}
                onChange={setPeriod}
                accessibilityLabel="Time period"
              />
            </Field>

            <Field label="Goal direction" help="“At most” turns Target into a Limit (useful for screen time or drinks).">
              <Segmented
                options={[
                  { key: 'atLeast', label: 'At least' },
                  { key: 'atMost', label: 'At most' },
                ]}
                value={direction}
                onChange={setDirection}
                accessibilityLabel="Goal direction"
              />
            </Field>

            {kind === 'number' ? (
              <Field label="How should we measure it?" help={AGG_HELP[aggregation]}>
                <Row className="flex-wrap gap-1.5">
                  {(Object.keys(AGG_LABEL) as Aggregation[]).map((k) => (
                    <Chip key={k} label={AGG_LABEL[k]} selected={k === aggregation} onPress={() => setAggregation(k)} />
                  ))}
                </Row>
              </Field>
            ) : null}

            {isDraft || identityId ? (
              <Field label={`Weight toward ${forName}`}>
                <Segmented
                  options={[
                    { key: '1', label: 'Low' },
                    { key: '2', label: 'Normal' },
                    { key: '4', label: 'High' },
                  ]}
                  value={String(weight) as '1' | '2' | '4'}
                  onChange={(k) => setWeight(Number(k) as Weight)}
                  accessibilityLabel="Weight"
                />
              </Field>
            ) : null}
          </View>
        ) : null}

        <Button label={isEdit ? 'Save changes' : isDraft ? `Add to ${forName}` : 'Add tracker'} disabled={!ready} onPress={save} />

        {!isEdit && !isDraft ? (
          <Text className="-mt-2 text-center font-body text-caption text-muted">New trackers show up on Today under Track, and in the Log sheet.</Text>
        ) : null}

        {isEdit && identityId && link ? (
          <>
            <Button kind="secondary" label={`Remove from ${forName}`} onPress={remove} />
            <Text className="-mt-3 text-center font-body text-caption text-muted">Removing keeps the tracker and its history.</Text>
          </>
        ) : null}
      </KeyboardAwareScrollView>
      <KeyboardBar />
    </View>
  );
}
