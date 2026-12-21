import DateTimePicker from '@react-native-community/datetimepicker';
import { router, useLocalSearchParams } from 'expo-router';
import { Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

import { goalsRepo } from '@/features/goals/repo';
import { useGoals } from '@/features/goals/store';
import { DUE_CHOICES, type DueChoice, dueFor } from '@/features/projects/domain';
import { toast } from '@/shared/components/toast';
import { Chip, Field, HeaderAction, ICON_STROKE, Input, KEYBOARD_OFFSET, KeyboardBar, Row, Segmented } from '@/shared/components/ui';
import { dayKey, fmt, parseDay } from '@/shared/lib/dates';
import { useData } from '@/shared/store/data';
import { useTheme } from '@/shared/theme';

const num = (s: string) => Number(s.replace(',', '.'));

/** Set a goal, or change one: what it is, who it serves, by when, and how it's measured. */
export default function GoalFormSheet() {
  const { goalId, identityId } = useLocalSearchParams<{ goalId?: string; identityId?: string }>();
  const p = useTheme();
  const today = useData((s) => s.day);
  const all = useData((s) => s.identities);
  const identities = all.filter((i) => i.archivedAt === null);
  const existing = useGoals().find((g) => g.id === goalId);
  // Read through plain locals: with the React Compiler on, `existing.x` here would be read even when there's no `existing`.
  const existingId = existing?.id ?? null;
  const existingTitle = existing?.title ?? '';
  const existingDue = existing?.due ?? null;

  const [title, setTitle] = useState(existingTitle);
  const [who, setWho] = useState<string | null>(existingId ? (existing?.identityId ?? null) : (identityId ?? null));
  const [choice, setChoice] = useState<DueChoice>(existingId ? (existingDue ? 'date' : 'none') : 'month');
  const [date, setDate] = useState(existingDue ?? dueFor('month', today));
  const [measure, setMeasure] = useState<'number' | 'milestones'>(existing?.measure ?? 'number');
  const [counting, setCounting] = useState(existing?.counting ?? '');
  const [start, setStart] = useState(String(existing?.start ?? 0));
  const [target, setTarget] = useState(existingId ? String(existing?.target ?? '') : '');
  const [unit, setUnit] = useState(existing?.unit ?? '');
  const [why, setWhy] = useState(existing?.why ?? '');
  const [first, setFirst] = useState('');

  const due = choice === 'none' ? null : choice === 'date' ? date : dueFor(choice, today);
  const numbersOk = start.trim() !== '' && target.trim() !== '' && Number.isFinite(num(start)) && Number.isFinite(num(target)) && num(start) !== num(target);
  const ready = title.trim() !== '' && (measure === 'milestones' || numbersOk);

  const save = () => {
    if (!ready) return;
    const input = {
      title,
      identityId: who,
      due,
      why,
      measure,
      counting: measure === 'number' ? counting : null,
      start: measure === 'number' ? num(start) : 0,
      target: measure === 'number' ? num(target) : 0,
      unit: measure === 'number' ? unit : '',
    };
    if (existingId) {
      goalsRepo.update(existingId, input);
      router.back();
      return;
    }
    const id = goalsRepo.add(input, first.trim() ? [first] : []);
    router.replace({ pathname: '/goal/[id]', params: { id } });
  };
  const remove = () =>
    Alert.alert(`Delete ${existingTitle}?`, 'Its tasks are kept, just no longer toward a goal.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          const gone = existingId ? goalsRepo.remove(existingId) : undefined;
          router.dismissTo('/identities');
          toast(`Deleted: ${existingTitle}`, gone ? { label: 'Undo', onPress: () => goalsRepo.restore(gone) } : undefined);
        },
      },
    ]);

  return (
    <View className="flex-1">
      {/* Scrolls the focused field clear of the keyboard and its toolbar. */}
      <KeyboardAwareScrollView bottomOffset={KEYBOARD_OFFSET} keyboardShouldPersistTaps="handled" contentContainerClassName="px-gutter pt-2 gap-5 pb-16">
        <Row className="-mx-2 h-header justify-between">
          <HeaderAction label="Cancel" onPress={() => router.back()} />
          <Text className="font-body-semibold text-label text-muted">{existing ? 'Goal' : 'New goal'}</Text>
          <View style={{ opacity: ready ? 1 : 0.4 }}>
            <HeaderAction label="Save" bold onPress={save} />
          </View>
        </Row>
        <Field label="Goal">
          <Input value={title} onChangeText={setTitle} placeholder="Run a half marathon" autoFocus={!existing} returnKeyType="done" />
        </Field>
        {identities.length ? (
          <Field label="Who does it serve?">
            <Row className="flex-wrap">
              {identities.map((i) => (
                <Chip key={i.id} label={i.name} selected={who === i.id} onPress={() => setWho(who === i.id ? null : i.id)} />
              ))}
              <Chip label="No one in particular" selected={who === null} onPress={() => setWho(null)} />
            </Row>
          </Field>
        ) : null}
        <Field label="Finish by">
          <Row className="flex-wrap">
            {DUE_CHOICES.map((c) => (
              <Chip key={c.key} label={c.label} selected={choice === c.key} onPress={() => setChoice(c.key)} />
            ))}
          </Row>
          {choice === 'date' ? (
            <Row className="justify-between rounded-md bg-card px-4 py-2">
              <Text className="font-body-semibold text-label text-ink">Due on</Text>
              <DateTimePicker
                value={parseDay(date)}
                mode="date"
                display="compact"
                minimumDate={existing ? undefined : parseDay(today)}
                onChange={(_, d) => d && setDate(dayKey(d))}
                accentColor={p.accent}
                themeVariant={p.scheme}
              />
            </Row>
          ) : due ? (
            <Text className="font-body text-caption text-muted">That’s {fmt.dowShort(due)}.</Text>
          ) : null}
        </Field>
        <Field label="Measure it with">
          <Segmented
            options={[
              { key: 'number', label: 'A number' },
              { key: 'milestones', label: 'Milestones' },
            ]}
            value={measure}
            onChange={setMeasure}
          />
          {measure === 'milestones' ? <Text className="font-body text-caption text-muted">No number to track. Progress is how many milestones you’ve reached.</Text> : null}
        </Field>
        {measure === 'number' ? (
          <>
            <Field label="What you’re counting">
              <Input value={counting} onChangeText={setCounting} placeholder="Longest run" returnKeyType="done" />
            </Field>
            <Row className="items-start gap-2">
              <View className="flex-1">
                <Field label="Starting at">
                  <Input value={start} onChangeText={setStart} keyboardType="decimal-pad" placeholder="5" />
                </Field>
              </View>
              <View className="flex-1">
                <Field label="Target">
                  <Input value={target} onChangeText={setTarget} keyboardType="decimal-pad" placeholder="21" />
                </Field>
              </View>
              <View className="flex-1">
                <Field label="Unit">
                  <Input value={unit} onChangeText={setUnit} placeholder="km" autoCapitalize="none" />
                </Field>
              </View>
            </Row>
            {start.trim() !== '' && target.trim() !== '' && !numbersOk ? <Text className="font-body text-caption text-muted">The start and the target need to be two different numbers.</Text> : null}
          </>
        ) : existing ? null : (
          <Field label="First milestone" help="You can add the rest on the goal’s page.">
            <Input value={first} onChangeText={setFirst} placeholder="Finish the outline" returnKeyType="done" />
          </Field>
        )}
        <Field label="Why it matters (optional)">
          <Input value={why} onChangeText={setWhy} multiline maxLength={200} placeholder="A line for the days it’s hard" />
        </Field>
        {existing ? (
          <Pressable onPress={remove} accessibilityRole="button" className="h-12 flex-row items-center justify-center gap-2 rounded-pill active:bg-chip">
            <Trash2 size={18} color={p.textMuted} strokeWidth={ICON_STROKE} />
            <Text className="font-body-bold text-[15px] leading-[18px] text-ink">Delete goal</Text>
          </Pressable>
        ) : null}
      </KeyboardAwareScrollView>
      <KeyboardBar />
    </View>
  );
}
