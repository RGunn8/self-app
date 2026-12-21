import DateTimePicker from '@react-native-community/datetimepicker';
import { router, useLocalSearchParams } from 'expo-router';
import { Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

import { DUE_CHOICES, type DueChoice, dueFor } from '@/features/projects/domain';
import { projectsRepo } from '@/features/projects/repo';
import { useProjects } from '@/features/projects/store';
import { tasksRepo } from '@/features/tasks/repo';
import { toast } from '@/shared/components/toast';
import { Chip, Field, HeaderAction, ICON_STROKE, Input, KEYBOARD_OFFSET, KeyboardBar, Row } from '@/shared/components/ui';
import { dayKey, fmt, parseDay } from '@/shared/lib/dates';
import { useData } from '@/shared/store/data';
import { useTheme } from '@/shared/theme';

/** Set a project up by hand, or change one: its name, who it serves, a date, and a first win. */
export default function ProjectFormSheet() {
  const { projectId, identityId } = useLocalSearchParams<{ projectId?: string; identityId?: string }>();
  const p = useTheme();
  const today = useData((s) => s.day);
  const all = useData((s) => s.identities);
  const identities = all.filter((i) => i.archivedAt === null);
  const existing = useProjects().find((x) => x.id === projectId);
  // Read through plain locals: with the React Compiler on, `existing.x` here would be read even when there's no `existing`.
  const existingId = existing?.id ?? null;
  const existingName = existing?.name ?? '';
  const existingDue = existing?.due ?? null;

  const [name, setName] = useState(existingName);
  const [who, setWho] = useState<string | null>(existingId ? (existing?.identityId ?? null) : (identityId ?? null));
  const [choice, setChoice] = useState<DueChoice>(existingId ? (existingDue ? 'date' : 'none') : 'twoWeeks');
  const [date, setDate] = useState(existingDue ?? dueFor('twoWeeks', today));
  const [first, setFirst] = useState('');
  const ready = name.trim() !== '';
  const due = choice === 'none' ? null : choice === 'date' ? date : dueFor(choice, today);

  const save = () => {
    if (!ready) return;
    const input = { name, identityId: who, due };
    if (existingId) {
      projectsRepo.update(existingId, input);
      router.back();
      return;
    }
    const id = projectsRepo.add(input);
    if (first.trim()) tasksRepo.add({ title: first, mins: null, day: null, time: null, identityIds: who ? [who] : [], link: null, projectId: id });
    router.replace({ pathname: '/project/[id]', params: { id } });
  };
  const remove = () =>
    Alert.alert(`Delete ${existingName}?`, 'Its tasks are kept, just no longer part of a project.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          const gone = existingId ? projectsRepo.remove(existingId) : undefined;
          router.dismissTo('/identities');
          toast(`Deleted: ${existingName}`, gone ? { label: 'Undo', onPress: () => projectsRepo.restore(gone) } : undefined);
        },
      },
    ]);

  return (
    <View className="flex-1">
      {/* Scrolls the focused field clear of the keyboard and its toolbar. */}
      <KeyboardAwareScrollView bottomOffset={KEYBOARD_OFFSET} keyboardShouldPersistTaps="handled" contentContainerClassName="px-gutter pt-2 gap-5 pb-16">
        <Row className="-mx-2 h-header justify-between">
          <HeaderAction label="Cancel" onPress={() => router.back()} />
          <Text className="font-body-semibold text-label text-muted">{existing ? 'Project' : 'New project'}</Text>
          <View style={{ opacity: ready ? 1 : 0.4 }}>
            <HeaderAction label="Save" bold onPress={save} />
          </View>
        </Row>
        {existing ? null : (
          <View className="gap-1">
            <Text className="font-heading text-display-sm text-ink">Set it up</Text>
            <Text className="font-body text-body-md text-muted">Something with a finish line. You’ll get there in wins.</Text>
          </View>
        )}
        <Field label="Name">
          <Input value={name} onChangeText={setName} placeholder="Japan trip prep" autoFocus={!existing} returnKeyType="done" />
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
        {existing ? null : (
          <Field label="First win" help="Starting is the hard part. Make it tiny.">
            <Input value={first} onChangeText={setFirst} placeholder="Check when my passport expires" returnKeyType="done" />
          </Field>
        )}
        {existing ? (
          <Pressable onPress={remove} accessibilityRole="button" className="h-12 flex-row items-center justify-center gap-2 rounded-pill active:bg-chip">
            <Trash2 size={18} color={p.textMuted} strokeWidth={ICON_STROKE} />
            <Text className="font-body-bold text-[15px] leading-[18px] text-ink">Delete project</Text>
          </Pressable>
        ) : null}
      </KeyboardAwareScrollView>
      <KeyboardBar />
    </View>
  );
}
