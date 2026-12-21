import { ArrowUp } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { KeyboardStickyView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { parseCapture, stripTags } from '@/features/journal/domain';
import { journalRepo } from '@/features/journal/repo';
import { logEntry } from '@/features/logging/actions';
import { parseLog } from '@/features/metrics/trackers';
import { formatTime } from '@/features/planning/domain';
import { formatMins } from '@/features/tasks/domain';
import { tasksRepo } from '@/features/tasks/repo';
import { toast } from '@/shared/components/toast';
import { ICON_STROKE, Overline, Pill, Row } from '@/shared/components/ui';
import { cx } from '@/shared/lib/cx';
import { addDays, fmt } from '@/shared/lib/dates';
import { useData } from '@/shared/store/data';
import { accentFor, elevation, layout, space, useTheme } from '@/shared/theme';

/** How far the bar floats above the bottom of the screen: clear of the tab bar. */
const ABOVE_TAB_BAR = layout.tabBarHeight + space.md;
/** The gap kept between the bar and the keyboard. */
const ABOVE_KEYBOARD = space.sm;

/** Where a new task landed, for the toast: "today at 2:00 PM", "Someday". */
export const whenWords = (day: string | null, time: string | null, today: string) =>
  day === null ? 'Someday' : `${dayWord(day, today).toLowerCase()}${time ? ` at ${formatTime(time)}` : ''}`;

export const dayWord = (day: string, today: string) => (day === today ? 'Today' : day === addDays(today, 1) ? 'Tomorrow' : fmt.dowShort(day));

/**
 * The line at the bottom of Today and the Journal. Whatever you type is a note. When it reads like
 * something you did ("ran 3 miles") it offers to log it to that tracker; when it reads like something
 * to do ("call mom tomorrow 2pm 20m #parent") it offers to make it a task.
 */
export function CaptureBar() {
  const p = useTheme();
  const insets = useSafeAreaInsets();
  const today = useData((s) => s.day);
  const planning = useData((s) => s.settings.planningEnabled);
  const all = useData((s) => s.identities);
  const identities = useMemo(() => all.filter((i) => i.archivedAt === null), [all]);
  const [draft, setDraft] = useState('');
  const metrics = useData((s) => s.metrics);
  const links = useData((s) => s.links);
  // Trackers that serve an identity; a log reads onto one of these first.
  const trackers = useMemo(() => metrics.filter((m) => links.some((l) => l.metricId === m.id)), [metrics, links]);
  const log = useMemo(() => parseLog(draft, trackers), [draft, trackers]);
  const logMetric = trackers.find((m) => m.id === log?.metricId);
  const logMetricId = logMetric?.id ?? null;
  const logFor = identities.filter((i) => links.some((l) => l.metricId === logMetricId && l.identityId === i.id));

  const capture = useMemo(() => (planning && !log ? parseCapture(draft, identities, today) : null), [planning, log, draft, identities, today]);
  const who = identities.find((i) => i.id === capture?.identityId);
  const bottom = insets.bottom + ABOVE_TAB_BAR;

  const clear = () => setDraft('');
  const saveNote = () => {
    const { body, identityIds } = stripTags(draft, identities);
    if (!body) return;
    journalRepo.add(body, identityIds);
    clear();
  };
  const logIt = () => {
    if (!log || !logMetric) return;
    if (logEntry(logMetric, log.value)) clear();
  };
  const addTask = () => {
    if (!capture) return;
    tasksRepo.add({ title: capture.title, mins: capture.mins, day: capture.day, time: capture.time, identityIds: capture.identityId ? [capture.identityId] : [], link: null });
    toast(`Task added · ${whenWords(capture.day, capture.time, today)}`);
    clear();
  };

  return (
    <KeyboardStickyView offset={{ opened: bottom - ABOVE_KEYBOARD }} style={{ position: 'absolute', left: 12, right: 12, bottom }}>
      <View className="gap-2">
        {log && logMetric ? (
          <View className="gap-2.5 rounded-md bg-card px-3.5 py-3" style={elevation.lg}>
            <Overline>Looks like something to log</Overline>
            <Row className="flex-wrap gap-1.5">
              <Text className="font-body-bold text-[15px] leading-5 text-ink">
                {logMetric.name} · {log.label}
              </Text>
              {logFor.map((i) => (
                <Pill key={i.id} label={i.name} bg={accentFor(p, i.accent).tint} fg={accentFor(p, i.accent).deep} />
              ))}
            </Row>
            <Row>
              <Pressable onPress={logIt} accessibilityRole="button" className="h-10 flex-1 items-center justify-center rounded-pill bg-accent active:bg-accent-pressed">
                <Text className="font-heading text-[15px] leading-[18px] text-on-accent">Log it</Text>
              </Pressable>
              <Pressable onPress={saveNote} accessibilityRole="button" className="h-10 flex-1 items-center justify-center rounded-pill border-[1.5px] border-field-border active:bg-chip">
                <Text className="font-body-bold text-[14px] leading-[18px] text-ink">Save as note</Text>
              </Pressable>
            </Row>
          </View>
        ) : null}
        {capture ? (
          <View className="gap-2.5 rounded-md bg-card px-3.5 py-3" style={elevation.lg}>
            <Overline>Looks like a task</Overline>
            <Text className="font-body-bold text-[15px] leading-5 text-ink">{capture.title}</Text>
            <Row className="flex-wrap gap-1.5">
              <Pill label={capture.day ? dayWord(capture.day, today) : 'Someday'} bg={p.chip} fg={p.text} />
              {capture.time ? <Pill label={formatTime(capture.time)} bg={p.chip} fg={p.text} /> : null}
              <Pill label={capture.mins !== null ? formatMins(capture.mins) : 'No estimate'} bg={p.chip} fg={p.text} />
              {who ? <Pill label={who.name} bg={accentFor(p, who.accent).tint} fg={accentFor(p, who.accent).deep} /> : null}
            </Row>
            <Row>
              <Pressable onPress={addTask} accessibilityRole="button" className="h-10 flex-1 items-center justify-center rounded-pill bg-accent active:bg-accent-pressed">
                <Text className="font-heading text-[15px] leading-[18px] text-on-accent">Add task</Text>
              </Pressable>
              <Pressable onPress={saveNote} accessibilityRole="button" className="h-10 flex-1 items-center justify-center rounded-pill border-[1.5px] border-field-border active:bg-chip">
                <Text className="font-body-bold text-[14px] leading-[18px] text-ink">Save as note</Text>
              </Pressable>
            </Row>
          </View>
        ) : null}
        <View className="flex-row items-center gap-2 rounded-pill border-[1.5px] border-field-border bg-card py-1.5 pl-[18px] pr-1.5" style={elevation.lg}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={saveNote}
            submitBehavior="submit"
            returnKeyType="done"
            placeholder={planning ? 'Log “ran 3 miles”, a note, or “call mom 2pm”' : 'Log “ran 3 miles”, or jot a note'}
            placeholderTextColor={p.neutral[500]}
            accessibilityLabel="Log, note or task"
            className="h-11 flex-1 py-0 font-body-semibold text-[15px] text-ink"
          />
          <Pressable
            onPress={saveNote}
            disabled={!draft.trim()}
            accessibilityRole="button"
            accessibilityLabel="Save note"
            accessibilityState={{ disabled: !draft.trim() }}
            className={cx('h-11 w-11 items-center justify-center rounded-full', draft.trim() ? 'bg-accent active:bg-accent-pressed' : 'bg-chip')}>
            <ArrowUp size={20} color={draft.trim() ? p.onAccent : p.textMuted} strokeWidth={ICON_STROKE} />
          </Pressable>
        </View>
      </View>
    </KeyboardStickyView>
  );
}
