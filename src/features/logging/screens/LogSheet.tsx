import { router, useLocalSearchParams } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

import { supportersOf } from '@/features/identities/views';
import { logEntry, logWin } from '@/features/logging/actions';
import { DateTimeCard } from '@/features/logging/components/DateTimeCard';
import type { Metric } from '@/features/metrics/model';
import { parseLog, trackerKind, trackerStatus } from '@/features/metrics/trackers';
import { Button, Chip, ICON_STROKE, KEYBOARD_OFFSET, KeyboardBar, Overline, Row, Stepper } from '@/shared/components/ui';
import { cx } from '@/shared/lib/cx';
import { today } from '@/shared/lib/dates';
import { pointsOf, useData } from '@/shared/store/data';
import { accentFor, useTheme } from '@/shared/theme';

const joinNames = (names: string[]) => (names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

/**
 * Log anything: type it the way you'd say it ("ran 3 miles"), pick a tracker, or log a win that
 * isn't a tracker. Opened on one tracker (`metricId`), it goes straight to the amount.
 */
export default function LogSheet() {
  const params = useLocalSearchParams<{ metricId?: string }>();
  const metrics = useData((s) => s.metrics);
  const [metricId, setMetricId] = useState<string | undefined>(params.metricId);
  const metric = metrics.find((m) => m.id === metricId);
  return (
    <View className="flex-1">
      {metric ? <ValueStep metric={metric} onBack={params.metricId ? undefined : () => setMetricId(undefined)} /> : <PickStep onPick={setMetricId} />}
      <KeyboardBar />
    </View>
  );
}

function PickStep({ onPick }: { onPick: (id: string) => void }) {
  const p = useTheme();
  const s = useData();
  const t = s.day || today();
  const [text, setText] = useState('');
  const [win, setWin] = useState('');
  const live = s.identities.filter((i) => i.archivedAt === null);
  const [winFor, setWinFor] = useState<string | null>(live.length === 1 ? live[0].id : null);

  // Trackers that serve an identity, with what's logged today.
  const trackers = useMemo(
    () =>
      s.metrics
        .map((m) => ({ m, who: supportersOf(s, m.id), status: trackerStatus(m, pointsOf(s, m.id), t) }))
        .filter((x) => x.who.length > 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [s.version, t],
  );
  const match = useMemo(
    () =>
      parseLog(
        text,
        trackers.map((x) => x.m),
      ),
    [text, trackers],
  );
  const matched = trackers.find((x) => x.m.id === match?.metricId);
  const runnable = s.systems.filter((sys) => !s.completions.some((c) => c.systemId === sys.id && c.date === t));

  const logTyped = () => {
    if (!match || !matched) return;
    if (logEntry(matched.m, match.value)) router.back();
  };
  const addWin = () => {
    if (!win.trim() || !winFor) return;
    logWin(winFor, win);
    router.back();
  };

  return (
    <KeyboardAwareScrollView bottomOffset={KEYBOARD_OFFSET} keyboardShouldPersistTaps="handled" contentContainerClassName="p-gutter pt-6 gap-5 pb-16">
      <View className="gap-1">
        <Text className="font-heading text-display-sm text-ink">What did you do?</Text>
        <Text className="font-body text-body-sm text-muted">Every log is a vote for who you’re becoming. No plan needed.</Text>
      </View>

      <View className="gap-2">
        <Row className="h-input gap-2 rounded-pill border-[1.5px] border-field-border bg-field pl-4 pr-1.5">
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder="ran 3 miles"
            placeholderTextColor={p.textMuted}
            returnKeyType="done"
            onSubmitEditing={logTyped}
            accessibilityLabel="What you did"
            className="flex-1 font-body text-[15px] text-ink"
          />
          <Pressable
            onPress={logTyped}
            disabled={!match}
            accessibilityRole="button"
            className={cx('h-9 items-center justify-center rounded-pill px-4', match ? 'bg-accent active:bg-accent-pressed' : 'bg-chip')}>
            <Text className={cx('font-body-bold text-[14px]', match ? 'text-on-accent' : 'text-muted')}>Log</Text>
          </Pressable>
        </Row>
        {text.trim() ? (
          <Text className="px-1 font-body-semibold text-caption text-muted">
            {match && matched
              ? `Will log ${match.label} to ${matched.m.name}`
              : 'Write what you did with an amount, like “wrote 400 words”, or pick a tracker below.'}
          </Text>
        ) : null}
      </View>

      {trackers.length ? (
        <View className="gap-2">
          <Overline>Or pick a tracker</Overline>
          <View className="flex-row flex-wrap gap-2">
            {trackers.map(({ m, status }) => (
              <Pressable
                key={m.id}
                onPress={() => onPick(m.id)}
                accessibilityRole="button"
                accessibilityLabel={`${m.name}, ${status.todayLine}`}
                className="min-h-[68px] w-[48.5%] gap-0.5 rounded-md bg-card p-3.5 active:bg-chip">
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

      {live.length ? (
        <View className="gap-2">
          <Overline>Or log a win</Overline>
          <Row className="h-input gap-2 rounded-pill border-[1.5px] border-field-border bg-field pl-4 pr-1.5">
            <TextInput
              value={win}
              onChangeText={setWin}
              placeholder="Took Leo to the library"
              placeholderTextColor={p.textMuted}
              returnKeyType="done"
              onSubmitEditing={addWin}
              accessibilityLabel="A win"
              className="flex-1 font-body text-[15px] text-ink"
            />
            <Pressable
              onPress={addWin}
              disabled={!win.trim() || !winFor}
              accessibilityRole="button"
              className={cx('h-9 items-center justify-center rounded-pill px-4', win.trim() && winFor ? 'bg-selected' : 'bg-chip')}>
              <Text className={cx('font-body-bold text-[14px]', win.trim() && winFor ? 'text-on-selected' : 'text-muted')}>Add</Text>
            </Pressable>
          </Row>
          {win.trim() ? (
            <Row className="flex-wrap gap-1.5">
              {live.map((i) => {
                const on = winFor === i.id;
                const acc = accentFor(p, i.accent);
                return <Chip key={i.id} label={i.name} selected={on} tint={on ? acc.tint : undefined} fg={on ? acc.deep : undefined} onPress={() => setWinFor(i.id)} />;
              })}
            </Row>
          ) : null}
        </View>
      ) : null}

      {runnable.length ? (
        <View className="gap-2">
          <Overline>Run a system</Overline>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2">
            {runnable.map((sys) => (
              <Chip
                key={sys.id}
                label={sys.name}
                onPress={() => {
                  router.back();
                  router.push(`/system/${sys.id}`);
                }}
              />
            ))}
          </ScrollView>
        </View>
      ) : null}
    </KeyboardAwareScrollView>
  );
}

function ValueStep({ metric, onBack }: { metric: Metric; onBack?: () => void }) {
  const p = useTheme();
  const s = useData();
  const yesno = trackerKind(metric) === 'yesno';
  const [value, setValue] = useState(String(metric.defaultAmount));
  const [when, setWhen] = useState(new Date());
  const [error, setError] = useState(false);
  const supporters = supportersOf(s, metric.id).map((i) => i.name);
  const n = yesno ? 1 : Number(value);
  const valid = yesno || (value.trim() !== '' && Number.isFinite(n) && n > 0);

  const add = () => {
    // A rare local write failure keeps the value, so nothing has to be typed again.
    if (!logEntry(metric, n, when)) {
      setError(true);
      return;
    }
    router.back();
  };

  return (
    <KeyboardAwareScrollView bottomOffset={KEYBOARD_OFFSET} keyboardShouldPersistTaps="handled" contentContainerClassName="p-gutter pt-5 gap-5">
      <Row className="justify-between">
        {onBack ? (
          <Pressable onPress={onBack} hitSlop={8} className="flex-row items-center">
            <ChevronLeft size={20} color={p.text} strokeWidth={ICON_STROKE} />
            <Text className="font-body-semibold text-label text-ink">All</Text>
          </Pressable>
        ) : (
          <View />
        )}
        <Text className="font-heading text-heading-card text-ink">{metric.name}</Text>
        <View className="w-10" />
      </Row>
      {yesno ? (
        <Text className="text-center font-heading text-display-sm text-ink">Done?</Text>
      ) : (
        <Stepper value={value} onChange={setValue} step={metric.step} unit={metric.unit} />
      )}
      <DateTimeCard value={when} onChange={setWhen} />
      {supporters.length ? (
        <Text className="text-center font-body-semibold text-label text-muted">Counts as a vote for {joinNames(supporters)}.</Text>
      ) : null}
      {error ? (
        <View className="rounded-md bg-chip p-4">
          <Text className="font-body text-body-sm text-ink">Couldn’t save that entry. It’s still here, so try again.</Text>
        </View>
      ) : null}
      <Button label={error ? 'Try again' : yesno ? 'Mark done' : `Log ${value || ''} ${metric.unit}`.trim()} disabled={!valid} onPress={add} />
    </KeyboardAwareScrollView>
  );
}
