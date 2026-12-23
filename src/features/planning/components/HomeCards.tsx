// The cards Home is built from: the invitation to plan the week, the one next win, the cleared
// list, and what's left over from yesterday.
import { router } from 'expo-router';
import { CalendarHeart, Check, Moon, X } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { SHUTDOWN } from '@/features/days/domain';
import { useTrackRows } from '@/features/metrics/components/TrackSection';
import { completeIntention, openSession, skipPlan } from '@/features/planning/actions';
import { useSystemMins } from '@/features/planning/budgetStore';
import { formatTime, metricIdsForPlan, type PlanItem, type PlanningPrompt } from '@/features/planning/domain';
import { formatMins } from '@/features/planning/mins';
import { Card, Chip, ICON_STROKE, Overline, Row } from '@/shared/components/ui';
import { cx } from '@/shared/lib/cx';
import { useData } from '@/shared/store/data';
import { accentFor, useTheme } from '@/shared/theme';

/** The two buttons a hero card ends with: one filled, one outlined, both shorter than a page button. */
export function HeroButton({ label, onPress, icon, outlined }: { label: string; onPress: () => void; icon?: ReactNode; outlined?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className={cx(
        'h-11 flex-row items-center justify-center gap-2 rounded-pill',
        outlined ? 'border-[1.5px] border-field-border px-[18px] active:bg-chip' : 'bg-accent px-[22px] active:bg-accent-pressed',
      )}>
      {icon}
      <Text className={outlined ? 'font-body-bold text-[15px] leading-[18px] text-ink' : 'font-heading text-heading-button text-on-accent'}>{label}</Text>
    </Pressable>
  );
}

/** Sunday and Monday, when the week has nothing planned yet: a way in, and a way to wave it off. */
export function WeekPromptCard({ prompt, today: t, onDismiss }: { prompt: Extract<PlanningPrompt, { kind: 'week' }>; today: string; onDismiss: () => void }) {
  const p = useTheme();
  const next = prompt.weekStart > t;
  return (
    <Card className="gap-3">
      <Row className="items-start gap-3">
        <View className="h-10 w-10 items-center justify-center rounded-full" style={{ backgroundColor: p.chip }}>
          <CalendarHeart size={19} color={p.accentText} strokeWidth={2.25} />
        </View>
        <View className="flex-1 gap-0.5">
          <Overline color={p.accentText}>{next ? 'Next week' : 'This week'} · not planned yet</Overline>
          <Text className="font-heading text-[20px] leading-6 text-ink">Ready to plan {next ? 'next' : 'the'} week?</Text>
          <Text className="font-body text-caption text-muted">
            A few minutes. Choose days for your {prompt.systems} {prompt.systems === 1 ? 'system' : 'systems'}.
          </Text>
        </View>
        <Pressable onPress={onDismiss} hitSlop={10} accessibilityRole="button" accessibilityLabel="Not this week" className="h-8 w-8 items-center justify-center">
          <X size={18} color={p.textMuted} strokeWidth={ICON_STROKE} />
        </Pressable>
      </Row>
      <Row>
        <View className="flex-1">
          <HeroButton label="Plan now" onPress={() => router.push({ pathname: '/plan/week/[weekStart]', params: { weekStart: prompt.weekStart } })} />
        </View>
        <HeroButton outlined label="Not now" onPress={onDismiss} />
      </Row>
    </Card>
  );
}

/** The one thing to do next. A session starts its checklist; an intention is done right here. */
export function NextWinCard({ item, earlier }: { item: PlanItem; earlier: boolean }) {
  const p = useTheme();
  const identities = useData((s) => s.identities);
  const steps = useData((s) => s.steps);
  const tracks = useTrackRows();
  const who = item.identityIds.map((id) => identities.find((i) => i.id === id)).filter((i) => i !== undefined);
  const acc = accentFor(p, who[0]?.accent);
  const systemMins = useSystemMins();
  const mins = item.kind === 'system' ? systemMins(item.plan.systemId) : null;
  const kicker = `${earlier ? `From earlier · ${formatTime(item.time!)}` : `Next win · ${item.time ? formatTime(item.time) : 'anytime'}`}${mins ? ` · ${formatMins(mins)}` : ''}`;
  const trackLine = metricIdsForPlan(item, steps)
    .map((id) => tracks.find((r) => r.m.id === id))
    .filter((r) => r !== undefined)
    .map((r) => (r.status.loggedToday ? `${r.m.name} · ${r.status.todayLine}` : `${r.m.name} · ${r.status.line}`))
    .join(' · ');
  const sub = [who.map((i) => i.name).join(' · '), trackLine || null].filter(Boolean).join(' · ');
  return (
    <Card className="gap-2.5 p-[18px]">
      <Pressable
        onPress={() => router.push({ pathname: '/plan/edit/[id]', params: { id: item.plan.id } })}
        accessibilityRole="button"
        accessibilityHint="Change time or day"
        className="gap-2.5">
        <Row>
          <View className="h-2 w-2 rounded-full" style={{ backgroundColor: acc.base }} />
          <Overline color={p.accentText}>{kicker}</Overline>
        </Row>
        <Text className="font-heading text-display-sm text-ink">{item.title}</Text>
        {sub ? <Text className="font-body text-caption text-muted">{sub}</Text> : null}
      </Pressable>
      <Row className="flex-wrap pt-1">
        {item.kind === 'system' ? (
          <HeroButton label="Start" onPress={() => openSession(item)} />
        ) : (
          <HeroButton label="Done" icon={<Check size={18} color={p.onAccent} strokeWidth={ICON_STROKE} />} onPress={() => completeIntention(item)} />
        )}
        <HeroButton outlined label="Not today" onPress={() => skipPlan(item)} />
      </Row>
    </Card>
  );
}

/** Nothing left open today: say so, and offer to close the day if it isn't closed yet. */
export function DayClearCard({ done, wrapped, onWrapUp }: { done: number; wrapped: boolean; onWrapUp: () => void }) {
  const p = useTheme();
  return (
    <Card className="gap-2.5 p-[18px]" tint={p.accents.runner.tint}>
      <Overline color={p.accents.runner.deep}>Today’s list is clear</Overline>
      <Text className="font-heading text-display-sm text-ink">{done > 0 ? `${done} ${done === 1 ? 'win' : 'wins'} today.` : 'Nothing left open.'}</Text>
      <Text className="font-body text-caption text-ink">
        {wrapped ? `${SHUTDOWN.doneLine} Rest counts too.` : `Add something small, or ${SHUTDOWN.startAction.toLowerCase()} while it’s fresh.`}
      </Text>
      {wrapped ? null : (
        <Row className="pt-1">
          <HeroButton label={SHUTDOWN.startAction} icon={<Moon size={18} color={p.onAccent} strokeWidth={ICON_STROKE} />} onPress={onWrapUp} />
        </Row>
      )}
    </Card>
  );
}

export interface CarryRow {
  key: string;
  title: string;
  /** The time it had, or its estimate. */
  meta: string | null;
  options: { label: string; onPress: () => void }[];
}

/** What didn't happen: yesterday's plans. Each gets one decision; none carry over on their own. */
export function CarryCard({ rows }: { rows: CarryRow[] }) {
  return (
    <View className="gap-3 rounded-md border-[1.5px] border-dashed border-field-border px-4 py-3.5">
      <View className="gap-0.5">
        <Text className="font-body-bold text-[15px] leading-5 text-ink">{rows.length} left over from before</Text>
        <Text className="font-body text-caption text-muted">No pressure. Pick what happens to {rows.length === 1 ? 'it' : 'each'}.</Text>
      </View>
      {rows.map((c) => (
        <View key={c.key} className="gap-2">
          <Text className="font-body-bold text-[14px] leading-[18px] text-ink">
            {c.title}
            {c.meta ? <Text className="font-body-semibold text-muted"> · {c.meta}</Text> : null}
          </Text>
          <Row className="flex-wrap gap-1.5">
            {c.options.map((o) => (
              <Chip key={o.label} label={o.label} onPress={o.onPress} />
            ))}
          </Row>
        </View>
      ))}
    </View>
  );
}
