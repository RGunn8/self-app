import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useShallow } from 'zustand/react/shallow';

import { createIdentity } from '@/features/identities/actions';
import { pausedLabel } from '@/features/identities/components/IdentityCard';
import { PRIORITIES, useIdentityViews } from '@/features/identities/views';
import { votesList, weeklyVotes } from '@/features/progress/domain';
import { logDataOf } from '@/features/progress/views';
import { Bar } from '@/shared/components/charts';
import { Avatar, Button, EmptyState, Overline, Row } from '@/shared/components/ui';
import { useData } from '@/shared/store/data';
import { accentFor, useTheme } from '@/shared/theme';

// Bar thickness encodes priority, so the list reads as weighted without implying a sum.
const THICKNESS = { core: 14, important: 10, supporting: 6 } as const;
/** How many weeks of wins the bars compare. */
const WEEKS = 4;

const winsWord = (n: number) => `${n} ${n === 1 ? 'win' : 'wins'}`;

/** Where your wins went: each identity's last four weeks, side by side and never added up. */
export function BalanceList() {
  const p = useTheme();
  const views = useIdentityViews();
  const logData = useData(useShallow(logDataOf));
  const day = useData((s) => s.day);

  const wins = useMemo(() => {
    const out = new Map<string, { total: number; thisWeek: number }>();
    for (const v of views) {
      const weeks = weeklyVotes(votesList(v.identity.id, logData, v.identity.restartedAt), day).slice(-WEEKS);
      out.set(v.identity.id, { total: weeks.reduce((sum, n) => sum + n, 0), thisWeek: weeks[weeks.length - 1] ?? 0 });
    }
    return out;
  }, [views, logData, day]);
  // The busiest identity fills its bar; the rest are measured against it.
  const most = Math.max(1, ...[...wins.values()].map((w) => w.total));

  return (
    <View className="gap-section">
      <Text className="font-body text-body-sm text-muted">Your wins for each identity over the last {WEEKS} weeks, side by side. Never added up.</Text>
      {views.length === 0 ? (
        <EmptyState title="Nothing to balance yet" body="Create an identity, and its wins show here next to the others." action={<Button label="Create an identity" onPress={createIdentity} />} />
      ) : null}
      {PRIORITIES.map((pr) => {
        const group = views.filter((v) => v.identity.priority === pr.key);
        if (!group.length) return null;
        return (
          <View key={pr.key} className="gap-4">
            <Overline>{pr.label}</Overline>
            {group.map((v) => {
              const acc = accentFor(p, v.identity.accent);
              const w = wins.get(v.identity.id) ?? { total: 0, thisWeek: 0 };
              return (
                <Pressable
                  key={v.identity.id}
                  onPress={() => router.push(`/identity/${v.identity.id}`)}
                  accessibilityRole="button"
                  className="gap-2 opacity-[1] active:opacity-[0.7]">
                  <Row className="justify-between">
                    <Row className="flex-1">
                      <Avatar marker={v.identity.marker} tint={acc.tint} size={32} />
                      <Text numberOfLines={1} className="shrink font-body-bold text-[16px] text-ink">
                        {v.identity.name}
                      </Text>
                    </Row>
                    <Text className="font-body-bold text-[16px] text-ink">{winsWord(w.total)}</Text>
                  </Row>
                  <Bar ratio={w.total / most} color={acc.base} track={acc.tint} thickness={THICKNESS[pr.key]} label={`${v.identity.name}: ${winsWord(w.total)} in the last ${WEEKS} weeks`} />
                  <Text className="font-body text-caption text-muted">{v.pause ? pausedLabel(v.pause) : `${w.thisWeek} this week`}</Text>
                </Pressable>
              );
            })}
          </View>
        );
      })}
    </View>
  );
}
