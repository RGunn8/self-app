import { router } from 'expo-router';
import { useMemo } from 'react';
import { Text, View } from 'react-native';

import { formatSteps, statusOf } from '@/features/days/domain';
import { useDayEvidence, useDayRecord } from '@/features/days/views';
import { logByDay } from '@/features/logging/domain';
import { formatAmount } from '@/features/metrics/domain';
import { dayPlan, formatTime } from '@/features/planning/domain';
import { usePlanData } from '@/features/planning/views';
import { DayRing } from '@/features/progress/components/DayRing';
import { useDayScore } from '@/features/progress/views';
import { Card, Chip, ListRow, Overline, Pill, Row } from '@/shared/components/ui';
import { fmt, today } from '@/shared/lib/dates';
import { useData } from '@/shared/store/data';
import { accentFor, useTheme } from '@/shared/theme';

function planNote(status: 'planned' | 'done' | 'skipped', time: string | null, day: string, t: string) {
  if (status === 'done') return 'Kept';
  if (status === 'skipped') return 'Not today';
  if (day < t) return 'Missed';
  return time ? formatTime(time) : 'Anytime';
}

/** Everything that happened on one day: rating, intention, plans, logs, systems, wins, reflection. */
export function DayRecap({ day, identityId }: { day: string; identityId: string | null }) {
  const p = useTheme();
  const s = useData();
  const t = today();
  const record = useDayRecord(day);
  const evidence = useDayEvidence(day);
  const planData = usePlanData();
  const dayScoreOf = useDayScore(day);
  const wholeDay = identityId === null;
  const filtered = s.identities.find((i) => i.id === identityId);
  const colorOf = (ids: string[]) => accentFor(p, s.identities.find((i) => i.id === (identityId ?? ids[0]))?.accent).base;
  const dot = (ids: string[]) => <View className="h-[10px] w-[10px] rounded-full" style={{ backgroundColor: colorOf(ids) }} />;

  const log = useMemo(
    () => logByDay({ entries: s.entries, metrics: s.metrics, links: s.links, completions: s.completions, systems: s.systems, systemIdentities: s.systemIdentities }, identityId).get(day),
    [s.entries, s.metrics, s.links, s.completions, s.systems, s.systemIdentities, identityId, day],
  );
  const plans = useMemo(() => {
    const items = dayPlan(day, planData);
    return identityId ? items.filter((i) => i.identityIds.includes(identityId)) : items;
  }, [day, planData, identityId]);
  const wins = identityId ? evidence.wins.filter((w) => w.identityId === identityId) : evidence.wins;

  const status = statusOf(record, day, t);
  const showRecord = wholeDay && record && (record.intention || record.steps !== null || record.reflection);
  const hasBody = !!(showRecord || plans.length || log?.entries.length || log?.systems.length || wins.length);
  const emptyTitle = wholeDay ? 'Nothing this day' : `Nothing this day for ${filtered?.name ?? 'this identity'}`;

  return (
    <View className="gap-2">
      <Row className="justify-between">
        <Text className="font-body-semibold text-label text-muted">{fmt.dowShort(day)}</Text>
        <Row className="gap-2">
          {wholeDay && status === 'rated' && record?.steps !== null && record?.steps !== undefined ? (
            <Pill label={record.steps === 0 ? 'Rest day' : formatSteps(record.steps)} bg={record.steps ? p.accent : p.chip} fg={record.steps ? p.onAccent : p.textMuted} />
          ) : null}
          {dayScoreOf && wholeDay ? <DayRing score={dayScoreOf} compact /> : null}
        </Row>
      </Row>

      {wholeDay && record?.intention ? (
        <Card className="gap-1">
          <Overline>Intention</Overline>
          <Text className="font-heading text-heading-card text-ink">{record.intention}</Text>
        </Card>
      ) : null}

      {plans.length ? (
        <>
          <Overline>Plans</Overline>
          {plans.map((item) => (
            <ListRow
              key={item.plan.id}
              left={dot(item.identityIds)}
              title={item.title}
              sub={item.identityIds.map((id) => s.identities.find((i) => i.id === id)?.name).filter(Boolean).join(' · ') || undefined}
              right={<Text className="font-body-semibold text-caption text-muted">{planNote(item.status, item.time, day, t)}</Text>}
            />
          ))}
        </>
      ) : null}

      {log?.entries.length ? (
        <>
          <Overline>Tracked</Overline>
          {log.entries.map(({ entry, metric, identityIds }) => (
            <ListRow
              key={entry.id}
              left={dot(identityIds)}
              title={metric.name}
              sub={`${entry.systemCompletionId ? 'System' : 'Manual'} · ${fmt.time(entry.loggedAt)}`}
              onPress={() => router.push(`/entry/${entry.id}`)}
              right={<Text className="text-label text-ink font-body-bold">{formatAmount(entry.value, metric.unit)}</Text>}
            />
          ))}
        </>
      ) : null}

      {log?.systems.length ? (
        <>
          <Overline>Systems</Overline>
          {log.systems.map(({ completion, system, identityIds }) => (
            <ListRow
              key={completion.id}
              left={dot(identityIds)}
              title={`✓ ${system.name}`}
              sub="Done"
              onPress={() => router.push(`/system/${system.id}`)}
            />
          ))}
        </>
      ) : null}

      {wins.length ? (
        <Card className="gap-2">
          <Overline>Wins</Overline>
          {wins.map((w, i) => (
            <Row key={i} className="gap-2.5">
              <View className="h-2 w-2 rounded-full" style={{ backgroundColor: colorOf([w.identityId]) }} />
              <Text className="flex-1 font-body text-body-sm text-ink">{w.text}</Text>
            </Row>
          ))}
        </Card>
      ) : null}

      {wholeDay && record?.reflection ? (
        <Card className="gap-1">
          <Overline>What helped</Overline>
          <Text className="font-body text-body-md text-ink">{record.reflection}</Text>
        </Card>
      ) : null}

      {!hasBody ? (
        <View className="gap-2 p-4 rounded-md border-[1.5px] border-dashed border-field-border">
          <Text className="font-body-semibold text-label text-ink">{emptyTitle}</Text>
          {day === t ? <Chip label="Log" onPress={() => router.push('/log')} /> : null}
        </View>
      ) : null}

      <ListRow title="See the day" sub="Intention, plans, and how the day went" onPress={() => router.push({ pathname: '/day/[day]', params: { day } })} />
    </View>
  );
}
