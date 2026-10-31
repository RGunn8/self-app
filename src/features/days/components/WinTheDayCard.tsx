import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { ChevronRight, Lock } from 'lucide-react-native';
import { useEffect, useRef } from 'react';
import { Pressable, Text, View } from 'react-native';

import { formatRecord, phaseOf, trackersLocked, unreviewedYesterday } from '@/features/days/domain';
import { GoalList } from '@/features/days/components/GoalList';
import { WeekStrip } from '@/features/days/components/WeekStrip';
import { useDayRecord, useRecord } from '@/features/days/views';
import { toast } from '@/shared/components/toast';
import { Avatar, Button, Card, HeaderAction, ICON_STROKE, Overline, Pill, Row } from '@/shared/components/ui';
import { formatTime } from '@/features/planning/domain';
import { addDays, clockTime, weekStart } from '@/shared/lib/dates';
import { useData } from '@/shared/store/data';
import { accentFor, useTheme } from '@/shared/theme';

const startDay = (day: string) => router.push({ pathname: '/day/[day]/start', params: { day } });
const reviewDay = (day: string) => router.push({ pathname: '/day/[day]/review', params: { day } });
const openDay = (day: string) => router.push({ pathname: '/day/[day]', params: { day } });
const logTracker = (metricId: string) => router.push({ pathname: '/log', params: { metricId } });

/** Today's intention in the morning, the review in the evening, and the week's record underneath. */
export function WinTheDayCard() {
  const p = useTheme();
  const t = useData((s) => s.day);
  const record = useDayRecord(t);
  const identities = useData((s) => s.identities);
  const yesterday = useData((s) => unreviewedYesterday(s.days, t));
  const ws = weekStart(t);
  const { week, streak } = useRecord(ws, 1);
  const phase = phaseOf(record, new Date().getHours());
  const lockTime = useData((s) => s.settings.planLockTime ?? null);
  const locked = trackersLocked(t, t, clockTime(), lockTime);
  const tomorrow = addDays(t, 1);
  const tomorrowPlanned = useData((s) => s.days.some((d) => d.day === tomorrow && (d.intention || s.dayGoals.some((g) => g.day === tomorrow))));
  const focus = identities.find((i) => i.id === record?.focusIdentityId);
  const acc = focus ? accentFor(p, focus.accent) : null;
  const goals = record?.goals ?? [];
  const met = goals.filter((g) => g.met).length;

  // Celebrate the moment the trackers win the day: only on the change, never on opening the app.
  const trackedWon = record?.trackedResult === 'won';
  const wasWon = useRef(trackedWon);
  useEffect(() => {
    if (trackedWon && !wasWon.current) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      toast('Day won. Every tracker hit.');
    }
    wasWon.current = trackedWon;
  }, [trackedWon]);

  return (
    <View className="gap-3">
      {yesterday ? (
        <Row className="justify-between rounded-md border-[1.5px] border-dashed border-field-border px-4 py-3">
          <Text className="flex-1 font-body text-body-sm text-muted" numberOfLines={2}>
            Yesterday: “{yesterday.intention}”. Did you win it?
          </Text>
          <HeaderAction label="Review" onPress={() => reviewDay(yesterday.day)} />
        </Row>
      ) : null}

      <Card className="gap-4" tint={acc?.tint}>
        <Row className="justify-between">
          <Overline color={acc?.deep}>Win the day</Overline>
          {phase === 'done' ? (
            <Pill label={record!.result === 'won' ? 'Day won' : 'Not this time'} bg={record!.result === 'won' ? p.accent : p.chip} fg={record!.result === 'won' ? p.onAccent : p.textMuted} />
          ) : null}
        </Row>

        {goals.length ? (
          <Pressable onPress={() => startDay(t)} accessibilityRole="button" accessibilityHint="Change today’s trackers" className="gap-3">
            <Text className="font-heading text-heading-card text-ink">
              {phase === 'done' ? 'Every tracker hit' : met === goals.length - 1 ? 'One more to win the day' : `${met} of ${goals.length} to win the day`}
            </Text>
            {record?.intention ? <Text className="font-body text-body-sm text-muted">{record.intention}</Text> : null}
            <GoalList goals={goals} onLog={phase === 'done' ? undefined : logTracker} />
            {locked && lockTime && phase !== 'done' ? (
              <Row className="gap-1.5">
                <Lock size={12} color={p.textMuted} strokeWidth={ICON_STROKE} />
                <Text className="font-body text-caption text-muted">Trackers locked at {formatTime(lockTime)}</Text>
              </Row>
            ) : null}
          </Pressable>
        ) : record?.intention ? (
          <Pressable onPress={() => startDay(t)} accessibilityRole="button" accessibilityHint="Edit today’s intention" className="gap-2">
            <Row className="gap-3">
              {focus ? <Avatar marker={focus.marker} tint={p.card} size={32} /> : null}
              <Text className="flex-1 font-heading text-heading-card text-ink">{record.intention}</Text>
            </Row>
            {phase === 'done' && record.reflection ? <Text className="font-body text-body-sm text-muted">{record.reflection}</Text> : null}
          </Pressable>
        ) : (
          <View className="gap-1">
            <Text className="font-heading text-heading-card text-ink">{phase === 'start' ? 'What would make today a win?' : 'Did you win today?'}</Text>
            <Text className="font-body text-body-sm text-muted">
              {phase === 'start'
                ? 'Decide it now, while the day is still yours. One sentence is enough.'
                : 'Look back at what happened and make the call. Only you decide.'}
            </Text>
          </View>
        )}

        {phase === 'start' ? <Button label="Set today’s intention" onPress={() => startDay(t)} /> : null}
        {phase === 'underway' ? (
          <Row className="justify-between">
            <Text className="flex-1 font-body text-caption text-muted">{goals.length ? 'Log as you go; the day is won when every tracker is hit.' : 'Review it tonight.'}</Text>
            <HeaderAction label="Review now" onPress={() => reviewDay(t)} />
          </Row>
        ) : null}
        {phase === 'review' ? <Button label="Review your day" onPress={() => reviewDay(t)} /> : null}
        {phase === 'review' || phase === 'done' ? (
          <Row className="justify-between">
            <Text className="flex-1 font-body text-caption text-muted">{tomorrowPlanned ? 'Tomorrow is planned.' : 'Decide tomorrow’s win tonight.'}</Text>
            <HeaderAction label={tomorrowPlanned ? 'See tomorrow' : 'Plan tomorrow'} onPress={() => (tomorrowPlanned ? openDay(tomorrow) : startDay(tomorrow))} />
          </Row>
        ) : null}

        <Pressable
          onPress={() => router.push({ pathname: '/wins/[weekStart]', params: { weekStart: ws } })}
          accessibilityRole="button"
          accessibilityLabel={`This week: ${week.won} won, ${week.lost} not. Open your week’s wins.`}
          className="gap-3 border-t border-divider pt-4">
          <Row className="justify-between">
            <Text className="font-body-semibold text-label text-muted">
              This week <Text className="font-body-bold text-ink">{formatRecord(week.won, week.lost)}</Text>
              {streak > 1 ? ` · ${streak} in a row` : ''}
            </Text>
            <ChevronRight size={18} color={p.textMuted} strokeWidth={ICON_STROKE} />
          </Row>
          <WeekStrip days={week.days} today={t} size={28} onPressDay={(d) => openDay(d.day)} />
        </Pressable>
      </Card>
    </View>
  );
}
