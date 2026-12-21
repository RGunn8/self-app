import { Check, Lock } from 'lucide-react-native';
import { Text, View } from 'react-native';

import type { StepKey, UnlockStep } from '@/features/progress/domain';
import { Bar } from '@/shared/components/charts';
import { Card, ICON_STROKE, Row } from '@/shared/components/ui';
import { fmt } from '@/shared/lib/dates';
import { useTheme } from '@/shared/theme';

type StepCopy = Partial<Record<StepKey, { label: string; detail: string }>>;

/** One identity's path (Identity screen). */
export const IDENTITY_STEPS: StepCopy = {
  first: { label: 'First entry', detail: 'Log anything you track for this identity to begin.' },
  alignment: { label: 'Alignment score', detail: 'See how closely your weeks match who you want to be.' },
  insights: { label: 'Insights', detail: 'Patterns across your identities, in plain words.' },
  year: { label: 'Your first year', detail: 'Compare this year with the last on your journey.' },
};

/** The whole app's path while the first data builds up (Progress). */
export const APP_STEPS: StepCopy = {
  first: { label: 'First entry', detail: 'Log anything you track to begin.' },
  alignment: { label: 'First scores', detail: 'How closely each identity’s weeks match your own targets.' },
  insights: { label: 'What helps', detail: 'Patterns in what you log, like what you do more of after a good night’s sleep.' },
  trends: { label: 'Month-on-month change', detail: 'Whether each identity is up or down on four weeks before.' },
};

/** What unlocks as data gathers. No streaks: days only ever add up. */
export function UnlockPath({
  title,
  steps,
  copy,
  accent,
}: {
  title: string;
  steps: UnlockStep[];
  copy: StepCopy;
  accent: { base: string; tint: string; deep: string };
}) {
  const p = useTheme();
  return (
    <Card>
      <Text className="font-body-bold text-overline uppercase text-muted">Getting started</Text>
      <Text className="font-heading text-heading-card text-ink">{title}</Text>
      <View className="gap-4 pt-1">
        {steps.map((s) => {
          const c = copy[s.key];
          if (!c) return null;
          const active = s.state === 'active';
          return (
            <Row key={s.key} className="items-start gap-3" accessibilityLabel={`${c.label}, ${s.state === 'done' ? 'unlocked' : active ? `${s.days} of ${s.of} days` : 'locked'}`}>
              <View
                className="h-7 w-7 items-center justify-center rounded-full"
                style={{ backgroundColor: s.state === 'done' ? accent.base : active ? accent.tint : p.chip }}>
                {s.state === 'done' ? (
                  <Check size={16} color={p.onAccent} strokeWidth={ICON_STROKE} />
                ) : s.state === 'locked' ? (
                  <Lock size={13} color={p.textMuted} strokeWidth={ICON_STROKE} />
                ) : (
                  <View className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: accent.base }} />
                )}
              </View>
              <View className="flex-1 gap-1">
                <Row className="justify-between">
                  <Text className={s.state === 'locked' ? 'font-body-semibold text-label text-muted' : 'font-body-bold text-label text-ink'}>{c.label}</Text>
                  <Text className="font-body text-caption text-muted">
                    {s.state === 'done'
                      ? 'Unlocked'
                      : active && s.key !== 'first' && s.key !== 'year'
                        ? `${s.days} of ${s.of} days`
                        : s.unlocksOn
                          ? (s.key === 'year' ? fmt.long : fmt.short)(s.unlocksOn)
                          : ''}
                  </Text>
                </Row>
                {s.state !== 'done' ? <Text className="font-body text-caption text-muted">{c.detail}</Text> : null}
                {active && s.key !== 'first' ? <Bar ratio={s.progress} color={accent.base} track={accent.tint} thickness={6} label={`${c.label} progress`} /> : null}
              </View>
            </Row>
          );
        })}
      </View>
    </Card>
  );
}
