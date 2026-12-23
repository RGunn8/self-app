import { router } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';

import { TrackSection, useTrackRows } from '@/features/metrics/components/TrackSection';
import { bringToToday, letGo, moveToTomorrow } from '@/features/planning/actions';
import { CarryCard, type CarryRow } from '@/features/planning/components/HomeCards';
import { PlanBlock } from '@/features/planning/components/PlanRow';
import {
  claimedMetricIds,
  formatTime,
  fromYesterday,
  nextUp,
  orderedDayPlan,
  suggestionBuckets,
  type Suggestion,
} from '@/features/planning/domain';
import { plansRepo } from '@/features/planning/repo';
import { usePlanData } from '@/features/planning/views';
import { cadenceLabel } from '@/features/systems/domain';
import { toast } from '@/shared/components/toast';
import { HeaderAction, ICON_STROKE, Overline, Row } from '@/shared/components/ui';
import { clockTime, today } from '@/shared/lib/dates';
import { useData } from '@/shared/store/data';
import { useTheme } from '@/shared/theme';

function DueRow({ suggestion, onAdd }: { suggestion: Suggestion; onAdd: () => void }) {
  const p = useTheme();
  const meta =
    suggestion.remaining !== null
      ? `${suggestion.remaining} left this week`
      : suggestion.time
        ? formatTime(suggestion.time)
        : cadenceLabel(suggestion.system.frequency, suggestion.system.timesPerWeek);

  return (
    <Pressable
      onPress={onAdd}
      accessibilityRole="button"
      accessibilityLabel={`Add ${suggestion.system.name}`}
      className="flex-row items-center gap-3 rounded-md bg-card px-4 py-3">
      <View className="h-6 w-6 items-center justify-center rounded-full border-2 border-dashed border-field-border">
        <Plus size={14} color={p.textMuted} strokeWidth={ICON_STROKE} />
      </View>
      <View className="flex-1">
        <Text className="font-body-bold text-[15px] text-ink">{suggestion.system.name}</Text>
        <Text className="font-body text-caption text-muted">{meta}</Text>
      </View>
    </Pressable>
  );
}

function DueSection({ title, items, day }: { title: string; items: Suggestion[]; day: string }) {
  if (!items.length) return null;
  const add = (s: Suggestion) => {
    const id = plansRepo.addSession(s.system.id, day, s.time);
    if (!id) toast('Couldn’t add that system. Make sure it’s saved and linked to an identity.');
  };
  return (
    <View className="gap-2">
      <Overline>{title}</Overline>
      {items.map((s) => (
        <DueRow key={s.system.id} suggestion={s} onAdd={() => add(s)} />
      ))}
    </View>
  );
}

/** Default Today body: planned list, due systems, logging, carry-over, quick add. */
export function MvpTodayContent() {
  const p = useTheme();
  const data = usePlanData();
  const steps = useData((s) => s.steps);
  const t = today();
  const items = useMemo(() => orderedDayPlan(t, data, 'list'), [t, data]);
  const { daily, weekly } = useMemo(() => suggestionBuckets(t, data), [t, data]);
  const yesterday = useMemo(() => fromYesterday(t, data), [t, data]);
  const open = items.filter((i) => i.status === 'planned');
  const done = items.filter((i) => i.status === 'done');
  const skipped = items.filter((i) => i.status === 'skipped');
  const up = nextUp(open, clockTime());
  const trackRows = useTrackRows();
  const claimed = claimedMetricIds(items, steps);
  const leftoverOpen = trackRows.filter((r) => !claimed.has(r.m.id) && !r.status.loggedToday);
  const leftoverLogged = trackRows.filter((r) => !claimed.has(r.m.id) && r.status.loggedToday);
  const leftoverCount = leftoverOpen.length + leftoverLogged.length;

  const carry: CarryRow[] = yesterday.map((c) => ({
    key: c.plan.id,
    title: c.title,
    meta: c.time ? formatTime(c.time) : null,
    options: [
      { label: 'Today', onPress: () => bringToToday([c]) },
      { label: 'Tomorrow', onPress: () => moveToTomorrow(c) },
      { label: 'Let go', onPress: () => letGo(c) },
    ],
  }));

  const quickAdd = () => router.push({ pathname: '/plan/quick/[day]', params: { day: t } });

  return (
    <View className="gap-4">
      {open.length || done.length ? (
        <View className="gap-2">
          <Row className="justify-between">
            <Overline>For today</Overline>
            {leftoverOpen.length ? <Text className="font-body-semibold text-caption text-muted">{leftoverOpen.length} to log</Text> : <View />}
          </Row>
          {items
            .filter((i) => i.status !== 'skipped')
            .map((i) => (
              <PlanBlock key={i.plan.id} item={i} next={up?.item.plan.id === i.plan.id} />
            ))}
        </View>
      ) : null}

      {daily.length || weekly.length ? (
        <View className="gap-4">
          <DueSection title="Every day" items={daily} day={t} />
          <DueSection title="This week" items={weekly} day={t} />
        </View>
      ) : null}

      {skipped.length ? (
        <View className="gap-2">
          <Overline>Not today</Overline>
          {skipped.map((i) => (
            <PlanBlock key={i.plan.id} item={i} />
          ))}
        </View>
      ) : null}

      {leftoverCount ? (
        <View className="gap-2">
          <Row className="justify-between">
            <Overline>Still to log</Overline>
            {trackRows.length ? <HeaderAction label="+ Log" onPress={() => router.push('/log')} /> : null}
          </Row>
          <TrackSection hideMetricIds={claimed} title={null} showLog={false} />
        </View>
      ) : trackRows.length ? (
        <Row className="justify-end">
          <HeaderAction label="+ Log" onPress={() => router.push('/log')} />
        </Row>
      ) : null}

      {carry.length ? <CarryCard rows={carry} /> : null}

      <Pressable onPress={quickAdd} accessibilityRole="button" className="flex-row items-center gap-2 py-1">
        <Plus size={18} color={p.textMuted} strokeWidth={ICON_STROKE} />
        <Text className="font-body-semibold text-label text-muted">Add for today</Text>
      </Pressable>
    </View>
  );
}