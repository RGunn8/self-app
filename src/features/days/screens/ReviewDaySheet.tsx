import { router, useLocalSearchParams } from 'expo-router';
import { Trophy } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { GoalList } from '@/features/days/components/GoalList';
import type { DayResult } from '@/features/days/model';
import { daysRepo } from '@/features/days/repo';
import { useDayEvidence, useDayRecord } from '@/features/days/views';
import { toast } from '@/shared/components/toast';
import { Avatar, Button, Card, Field, ICON_STROKE, Input, KeyboardBar, Overline, Row, Screen } from '@/shared/components/ui';
import { cx } from '@/shared/lib/cx';
import { fmt, parseDay, today } from '@/shared/lib/dates';
import { useData } from '@/shared/store/data';
import { accentFor, useTheme } from '@/shared/theme';

const CHOICES: { key: DayResult; label: string; prompt: string }[] = [
  { key: 'won', label: 'I won the day', prompt: 'What made the difference?' },
  { key: 'lost', label: 'Not this time', prompt: 'What would you do differently tomorrow?' },
];

/** Evening: what you set out to do, what actually happened, and your call. */
export default function ReviewDaySheet() {
  const { day } = useLocalSearchParams<{ day: string }>();
  const p = useTheme();
  const record = useDayRecord(day);
  const evidence = useDayEvidence(day);
  const identities = useData((s) => s.identities);
  const [result, setResult] = useState<DayResult | null>(record?.result ?? null);
  const [reflection, setReflection] = useState(record?.reflection ?? '');
  const focus = identities.find((i) => i.id === record?.focusIdentityId);
  const colorOf = (id: string) => accentFor(p, identities.find((i) => i.id === id)?.accent).base;
  const name = day === today() ? 'today' : fmt.dayName(parseDay(day).getDay());
  const quiet = evidence.wins.length === 0 && evidence.kept === 0;

  const save = () => {
    if (!result) return;
    daysRepo.review(day, result, reflection);
    toast(result === 'won' ? 'Day won. That’s one for the record.' : 'Noted. Tomorrow is a fresh start.');
    router.back();
  };

  return (
    <View className="flex-1">
      <Screen modal contentContainerClassName="pt-6">
        <View className="gap-2">
          <Text className="font-body text-body-sm text-muted">{fmt.dowShort(day)}</Text>
          <Text className="font-heading text-display-sm text-ink">How did {name} go?</Text>
        </View>

        {record?.intention ? (
          <Card tint={focus ? accentFor(p, focus.accent).tint : undefined}>
            <Overline>You set out to</Overline>
            <Row className="gap-3">
              {focus ? <Avatar marker={focus.marker} tint={p.card} size={32} /> : null}
              <Text className="flex-1 font-heading text-heading-card text-ink">{record.intention}</Text>
            </Row>
          </Card>
        ) : null}

        {record?.goals.length ? (
          <View className="gap-3">
            <Overline>Your trackers</Overline>
            <GoalList goals={record.goals} />
            <Text className="font-body text-caption text-muted">
              {record.trackedResult === 'won' ? 'Every tracker hit: the day is won.' : 'Your call below is what counts.'}
            </Text>
          </View>
        ) : null}

        <View className="gap-2">
          <Overline>What happened</Overline>
          {evidence.planned ? (
            <Text className="font-body-semibold text-body-md text-ink">
              {evidence.kept} of {evidence.planned} {evidence.planned === 1 ? 'plan' : 'plans'} kept
            </Text>
          ) : null}
          {evidence.wins.map((w, i) => (
            <Row key={i} className="gap-2.5">
              <View className="h-2 w-2 rounded-full" style={{ backgroundColor: colorOf(w.identityId) }} />
              <Text className={cx('flex-1 text-body-sm text-ink', w.kind === 'daily' ? 'font-body' : 'font-body-semibold')}>{w.text}</Text>
            </Row>
          ))}
          {quiet ? <Text className="font-body text-body-sm text-muted">Nothing logged. Some wins don’t show up in numbers. You decide.</Text> : null}
        </View>

        <View className="gap-3">
          <Overline>Did you win the day?</Overline>
          <Row className="gap-3">
            {CHOICES.map((c) => {
              const on = result === c.key;
              return (
                <Pressable
                  key={c.key}
                  onPress={() => setResult(c.key)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  className={cx(
                    'h-[88px] flex-1 items-center justify-center gap-2 rounded-md border-[1.5px]',
                    on ? (c.key === 'won' ? 'border-accent bg-accent' : 'border-selected bg-selected') : 'border-field-border',
                  )}>
                  {c.key === 'won' ? <Trophy size={22} color={on ? p.onAccent : p.text} strokeWidth={ICON_STROKE} /> : null}
                  <Text className={cx('font-body-bold text-[15px]', on ? (c.key === 'won' ? 'text-on-accent' : 'text-on-selected') : 'text-ink')}>{c.label}</Text>
                </Pressable>
              );
            })}
          </Row>
        </View>

        {result ? (
          <Field label={`${CHOICES.find((c) => c.key === result)!.prompt} (optional)`}>
            <Input value={reflection} onChangeText={setReflection} multiline maxLength={280} placeholder="A line for future you" />
          </Field>
        ) : null}

        <Button label="Save review" disabled={!result} onPress={save} />
      </Screen>
      <KeyboardBar />
    </View>
  );
}
