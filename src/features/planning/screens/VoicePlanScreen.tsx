import { router, useLocalSearchParams } from 'expo-router';
import { Mic, Repeat, Square, X } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { dayLoad } from '@/features/planning/budget';
import { budgetItems, useDayHours, useSystemMins } from '@/features/planning/budgetStore';
import { BudgetMeter } from '@/features/planning/components/BudgetMeter';
import { dayPlan, formatTime } from '@/features/planning/domain';
import { offerRemindersOnce } from '@/features/planning/reminders';
import { plansRepo } from '@/features/planning/repo';
import { usePlanData } from '@/features/planning/views';
import { readSpokenDay } from '@/features/planning/voicePlan';
import { useDictation } from '@/features/tasks/dictation';
import { formatMins, tasksOn } from '@/features/tasks/domain';
import { tasksRepo } from '@/features/tasks/repo';
import { useTasks } from '@/features/tasks/store';
import { toast } from '@/shared/components/toast';
import { Button, HeaderAction, ICON_STROKE, KEYBOARD_OFFSET, KeyboardBar, Overline, Row } from '@/shared/components/ui';
import { cx } from '@/shared/lib/cx';
import { addDays, fmt } from '@/shared/lib/dates';
import { useData } from '@/shared/store/data';
import { accentFor, useTheme } from '@/shared/theme';

const dayName = (day: string, today: string) => (day === today ? 'today' : day === addDays(today, 1) ? 'tomorrow' : fmt.dowShort(day).split(',')[0]);

/**
 * Plan a day by saying it: "run at 7, then the report for two hours, and call mom after dinner".
 * What you say is split into things to do. A thing that names one of your systems becomes a session
 * of it; the rest become tasks. You can switch or drop any of them before they're added.
 */
export default function VoicePlanScreen() {
  const { day } = useLocalSearchParams<{ day: string }>();
  const p = useTheme();
  const insets = useSafeAreaInsets();
  const today = useData((s) => s.day);
  const data = usePlanData();
  const allTasks = useTasks();
  const systemMins = useSystemMins();
  const hours = useDayHours(day);
  const identities = useMemo(() => data.identities.filter((i) => i.archivedAt === null), [data.identities]);
  const [text, setText] = useState('');
  const dictation = useDictation(text, setText);
  // Changes made to what was heard: dropped pieces, and pieces switched from a system to a task.
  const [dropped, setDropped] = useState<string[]>([]);
  const [asTask, setAsTask] = useState<string[]>([]);

  const planned = useMemo(() => dayPlan(day, data), [day, data]);
  const onDay = useMemo(() => tasksOn(allTasks, day), [allTasks, day]);
  const plannedSystems = useMemo(() => new Set(planned.filter((i) => i.status !== 'skipped').map((i) => i.plan.systemId)), [planned]);
  const heard = useMemo(() => readSpokenDay(text, identities, data.systems, today), [text, identities, data.systems, today]);

  const items = heard
    .filter((h) => !dropped.includes(h.key))
    .map((h) => {
      const systemId = h.systemId && !asTask.includes(h.key) ? h.systemId : null;
      const system = data.systems.find((s) => s.id === systemId);
      const identityId = systemId ? (data.systemIdentities.find((x) => x.systemId === systemId)?.identityId ?? null) : h.identityId;
      return {
        ...h,
        systemId,
        system,
        identityId,
        mins: systemId ? (systemMins(systemId) ?? h.mins) : h.mins,
        already: systemId !== null && plannedSystems.has(systemId),
        matched: h.systemId,
      };
    });
  const adding = items.filter((i) => !i.already);
  const load = dayLoad([
    ...budgetItems(planned, onDay, systemMins),
    ...adding.map((i) => ({ kind: i.systemId ? ('system' as const) : ('task' as const), mins: i.mins, identityId: i.identityId, done: false })),
  ]);
  const colorOf = (id: string | null) => accentFor(p, identities.find((i) => i.id === id)?.accent).base;
  const when = dayName(day, today);

  const save = () => {
    dictation.stop();
    for (const i of adding) {
      if (i.systemId) plansRepo.addSession(i.systemId, day, i.time);
      else tasksRepo.add({ title: i.title, mins: i.mins, day, time: i.time, identityIds: i.identityId ? [i.identityId] : [], link: null });
    }
    toast(`Added ${adding.length} to ${when}`);
    router.back();
    if (adding.some((i) => i.time !== null)) offerRemindersOnce().catch(() => {});
  };

  return (
    <View className="flex-1 bg-bg" style={{ paddingTop: insets.top }}>
      <Row className="h-header justify-between px-3">
        <HeaderAction label="Cancel" onPress={() => router.back()} />
        <HeaderAction label="Type it instead" onPress={() => router.replace({ pathname: '/plan/[day]', params: { day } })} />
      </Row>
      <KeyboardAwareScrollView
        bottomOffset={KEYBOARD_OFFSET}
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="px-gutter pt-2 gap-5"
        contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}>
        <View className="gap-1">
          <Text className="font-heading text-display-sm text-ink">What’s on {when}?</Text>
          <Text className="font-body text-body-md text-muted">Say it like you’d tell a friend: “run at 7, then the report for two hours, and call mom at 6.”</Text>
        </View>

        <View className="items-center gap-2 py-2">
          <Pressable
            onPress={dictation.toggle}
            accessibilityRole="button"
            accessibilityLabel={dictation.listening ? 'Stop listening' : 'Start talking'}
            className={cx('h-20 w-20 items-center justify-center rounded-full', dictation.listening ? 'bg-selected' : 'bg-accent active:bg-accent-pressed')}>
            {dictation.listening ? <Square size={26} color={p.onSelected} fill={p.onSelected} strokeWidth={ICON_STROKE} /> : <Mic size={32} color={p.onAccent} strokeWidth={ICON_STROKE} />}
          </Pressable>
          <Text className="font-body-semibold text-label text-muted">{dictation.listening ? 'Listening… tap to stop' : text ? 'Tap to add more' : 'Tap and start talking'}</Text>
        </View>

        <TextInput
          value={text}
          onChangeText={setText}
          multiline
          placeholder="Or type it here"
          placeholderTextColor={p.textMuted}
          accessibilityLabel="Your day, in your words"
          className="min-h-[88px] rounded-md bg-card px-4 py-3 font-body text-[16px] leading-6 text-ink"
          style={{ textAlignVertical: 'top' }}
        />

        {heard.length ? (
          <View className="gap-2">
            <Overline>What I heard</Overline>
            {items.map((i) => (
              <Row key={i.key} className="gap-3 rounded-md bg-card px-4 py-3" style={i.already ? { opacity: 0.55 } : null}>
                <View className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: colorOf(i.identityId) }} />
                <View className="flex-1 gap-0.5">
                  <Text className="font-body-bold text-[15px] text-ink">{i.system ? i.system.name : i.title}</Text>
                  <Text numberOfLines={1} className="font-body text-caption text-muted">
                    {[i.already ? `Already on ${when}` : i.system ? 'Session' : 'Task', i.time ? formatTime(i.time) : 'Anytime', i.mins ? formatMins(i.mins) : null].filter(Boolean).join(' · ')}
                  </Text>
                </View>
                {i.matched ? (
                  <Pressable
                    onPress={() => setAsTask((cur) => (cur.includes(i.key) ? cur.filter((k) => k !== i.key) : [...cur, i.key]))}
                    hitSlop={6}
                    accessibilityRole="button"
                    accessibilityLabel={i.systemId ? `Make ${i.title} a task instead` : `Make it a session of ${data.systems.find((s) => s.id === i.matched)?.name ?? 'the system'}`}
                    className="flex-row items-center gap-1 rounded-pill bg-chip px-2.5 py-1">
                    <Repeat size={12} color={p.textMuted} strokeWidth={ICON_STROKE} />
                    <Text className="font-body-bold text-[12px] leading-4 text-ink">{i.systemId ? 'Task' : 'Session'}</Text>
                  </Pressable>
                ) : null}
                <Pressable onPress={() => setDropped((cur) => [...cur, i.key])} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Drop ${i.title}`}>
                  <X size={18} color={p.textMuted} strokeWidth={ICON_STROKE} />
                </Pressable>
              </Row>
            ))}
            {dropped.length ? (
              <View className="items-start">
                <HeaderAction label={`Bring back ${dropped.length} dropped`} onPress={() => setDropped([])} />
              </View>
            ) : null}
          </View>
        ) : null}

        {heard.length ? <BudgetMeter load={load} hours={hours} /> : null}
        {load.mins > hours * 60 ? <Text className="-mt-3 font-body text-caption text-muted">That’s more than your {hours}h. You can still add it.</Text> : null}

        <Button label={adding.length ? `Add ${adding.length} to ${when}` : 'Say what’s on your day'} disabled={adding.length === 0} onPress={save} />
      </KeyboardAwareScrollView>
      <KeyboardBar />
    </View>
  );
}
