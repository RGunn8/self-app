import { router } from 'expo-router';
import { Mic, Square } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

import { dayWord, whenWords } from '@/features/journal/components/CaptureBar';
import { parseCapture } from '@/features/journal/domain';
import { logEntry } from '@/features/logging/actions';
import { parseLog, trackerStatus } from '@/features/metrics/trackers';
import { formatTime } from '@/features/planning/domain';
import { useDictation } from '@/features/tasks/dictation';
import { dayChoices, ESTIMATES, formatMins } from '@/features/tasks/domain';
import { tasksRepo } from '@/features/tasks/repo';
import { toast } from '@/shared/components/toast';
import { Button, Chip, Field, HeaderAction, ICON_STROKE, KEYBOARD_OFFSET, KeyboardBar, NavHeader, Overline, Row } from '@/shared/components/ui';
import { cx } from '@/shared/lib/cx';
import { pointsOf, useData } from '@/shared/store/data';
import { accentFor, useTheme } from '@/shared/theme';

/**
 * The plus button's screen: say or type what you did or what to do. "ran 3 miles" logs to that
 * tracker; anything else is a task, with its day, time, estimate and #identity read out of what you
 * said ("call mom tomorrow 2pm 20m") as choices you can change. With nothing typed, trackers are
 * there to pick.
 */
export default function AddScreen() {
  const p = useTheme();
  const today = useData((s) => s.day);
  const all = useData((s) => s.identities);
  const metrics = useData((s) => s.metrics);
  const links = useData((s) => s.links);
  const pointsByMetric = useData((s) => s.pointsByMetric);
  const identities = useMemo(() => all.filter((i) => i.archivedAt === null), [all]);
  const [text, setText] = useState('');
  const dictation = useDictation(text, setText);
  const [asTask, setAsTask] = useState(false);

  // Trackers that serve an identity, with what's logged today, for reading logs and for the tiles.
  const trackers = useMemo(
    () => metrics.filter((m) => links.some((l) => l.metricId === m.id)).map((m) => ({ m, status: trackerStatus(m, pointsOf({ pointsByMetric }, m.id), today) })),
    [metrics, links, pointsByMetric, today],
  );
  const log = useMemo(
    () =>
      asTask
        ? null
        : parseLog(
            text,
            trackers.map((x) => x.m),
          ),
    [asTask, text, trackers],
  );
  const logMetric = trackers.find((x) => x.m.id === log?.metricId)?.m;

  // What was read from the text, until a choice below is tapped (undefined = follow the text).
  const read = useMemo(() => parseCapture(text, identities, today, true), [text, identities, today]);
  const readTitle = read?.title ?? '';
  const readDay = read?.day ?? null;
  const readTime = read?.time ?? null;
  const readMins = read?.mins ?? null;
  const readIdentity = read?.identityId ?? null;
  const [dayPick, setDayPick] = useState<string | null | undefined>(undefined);
  const [timeCleared, setTimeCleared] = useState(false);
  const [minsPick, setMinsPick] = useState<number | null | undefined>(undefined);
  const [identityPick, setIdentityPick] = useState<string | null | undefined>(undefined);

  // A task with no day named goes on today: the plus is for what's in front of you.
  const day = dayPick !== undefined ? dayPick : (readDay ?? today);
  const time = timeCleared || day === null ? null : readTime;
  const mins = minsPick !== undefined ? minsPick : readMins;
  const identityId = identityPick !== undefined ? identityPick : readIdentity;
  const ready = readTitle !== '';

  const logIt = () => {
    if (!log || !logMetric) return;
    dictation.stop();
    if (logEntry(logMetric, log.value)) router.back();
  };
  const add = () => {
    if (log) return logIt();
    if (!ready) return;
    dictation.stop();
    tasksRepo.add({ title: readTitle, mins, day, time, identityIds: identityId ? [identityId] : [], link: null });
    toast(`Task added · ${whenWords(day, time, today)}`);
    router.back();
  };

  const days = dayChoices(today, 5);
  const estimates = readMins !== null && !ESTIMATES.includes(readMins as (typeof ESTIMATES)[number]) ? [...ESTIMATES, readMins].sort((a, b) => a - b) : [...ESTIMATES];

  return (
    <View className="flex-1 bg-bg">
      <NavHeader back={false} title={log ? 'Log it' : 'Log or add'} left={<HeaderAction label="Cancel" onPress={() => router.back()} />} right={<HeaderAction label={log ? 'Log' : 'Add'} bold onPress={add} />} />
      <KeyboardAwareScrollView bottomOffset={KEYBOARD_OFFSET} keyboardShouldPersistTaps="handled" contentContainerClassName="px-gutter pt-2 gap-5 pb-16">
        <View className="gap-3">
          <TextInput
            value={text}
            onChangeText={setText}
            autoFocus
            multiline
            placeholder="Ran 3 miles, or call mom tomorrow 2pm"
            placeholderTextColor={p.textMuted}
            accessibilityLabel="What you did, or what to do"
            className="min-h-[96px] font-heading text-display-sm text-ink"
            style={{ textAlignVertical: 'top' }}
          />
          <Row className="gap-3">
            <Pressable
              onPress={dictation.toggle}
              accessibilityRole="button"
              accessibilityLabel={dictation.listening ? 'Stop listening' : 'Say it'}
              className={cx('h-14 w-14 items-center justify-center rounded-full', dictation.listening ? 'bg-selected' : 'bg-accent active:bg-accent-pressed')}>
              {dictation.listening ? <Square size={20} color={p.onSelected} fill={p.onSelected} strokeWidth={ICON_STROKE} /> : <Mic size={24} color={p.onAccent} strokeWidth={ICON_STROKE} />}
            </Pressable>
            <Text className="flex-1 font-body text-body-sm text-muted">
              {dictation.listening ? 'Listening… tap to stop.' : 'Tap to say it, or type. “Ran 3 miles” logs it; anything else becomes a task.'}
            </Text>
          </Row>
        </View>

        {log && logMetric ? (
          <View className="gap-3 rounded-md bg-card p-4">
            <Overline>Looks like something to log</Overline>
            <Text className="font-heading text-heading-card text-ink">
              {logMetric.name} · {log.label}
            </Text>
            <Button label="Log it" onPress={logIt} />
            <View className="items-start">
              <HeaderAction label="Make it a task instead" onPress={() => setAsTask(true)} />
            </View>
          </View>
        ) : null}

        {!log && !text.trim() && trackers.length ? (
          <View className="gap-2">
            <Overline>Or pick a tracker</Overline>
            <View className="flex-row flex-wrap gap-2">
              {trackers.map(({ m, status }) => (
                <Pressable
                  key={m.id}
                  onPress={() => router.replace({ pathname: '/log', params: { metricId: m.id } })}
                  accessibilityRole="button"
                  accessibilityLabel={`Log ${m.name}, ${status.todayLine}`}
                  className="min-h-[64px] w-[48.5%] gap-0.5 rounded-md bg-card p-3.5 active:bg-chip">
                  <Text numberOfLines={1} className="font-body-bold text-[15px] text-ink">
                    {m.name}
                  </Text>
                  <Text numberOfLines={1} className="font-body text-caption text-muted">
                    {status.todayLine}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}

        {ready && !log ? (
          <>
            <Field label="When">
              <Row className="flex-wrap">
                {days.map((d) => (
                  <Chip key={d} label={dayWord(d, today)} selected={day === d} onPress={() => setDayPick(d)} />
                ))}
                <Chip label="Someday" selected={day === null} onPress={() => setDayPick(null)} />
              </Row>
              {time ? (
                <Row className="gap-2">
                  <Text className="font-body-semibold text-label text-ink">At {formatTime(time)}</Text>
                  <HeaderAction label="No time" onPress={() => setTimeCleared(true)} />
                </Row>
              ) : null}
            </Field>
            <Field label="How long">
              <Row className="flex-wrap">
                <Chip label="Not sure" selected={mins === null} onPress={() => setMinsPick(null)} />
                {estimates.map((m) => (
                  <Chip key={m} label={formatMins(m)} selected={mins === m} onPress={() => setMinsPick(m)} />
                ))}
              </Row>
            </Field>
            {identities.length ? (
              <Field label="For who you want to be">
                <Row className="flex-wrap">
                  <Chip label="None" selected={identityId === null} onPress={() => setIdentityPick(null)} />
                  {identities.map((i) => {
                    const acc = accentFor(p, i.accent);
                    return <Chip key={i.id} label={i.name} selected={identityId === i.id} tint={identityId === i.id ? acc.tint : undefined} fg={identityId === i.id ? acc.deep : undefined} onPress={() => setIdentityPick(i.id)} />;
                  })}
                </Row>
              </Field>
            ) : null}
            <Button label={`Add to ${day === null ? 'Someday' : dayWord(day, today).toLowerCase()}`} onPress={add} />
          </>
        ) : null}

      </KeyboardAwareScrollView>
      <KeyboardBar />
    </View>
  );
}
