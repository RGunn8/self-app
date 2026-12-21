import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useShallow } from 'zustand/react/shallow';

import { votesList, weeklyVotes } from '@/features/progress/domain';
import { logDataOf } from '@/features/progress/views';
import { useData } from '@/shared/store/data';
import { accentFor, useTheme } from '@/shared/theme';

/** Wins this week for each identity, at the top of Today: who you're becoming comes first. */
export function VotesThisWeek() {
  const p = useTheme();
  const identities = useData((s) => s.identities);
  const logData = useData(useShallow(logDataOf));
  const day = useData((s) => s.day);
  const rows = useMemo(
    () =>
      identities
        .filter((i) => i.archivedAt === null)
        .map((i) => {
          const weeks = weeklyVotes(votesList(i.id, logData, i.restartedAt), day, 2);
          return { identity: i, now: weeks[1], more: weeks[1] - weeks[0] };
        }),
    [identities, logData, day],
  );
  if (rows.length === 0) return null;
  return (
    <View className="gap-1.5 pt-1">
      <Text className="font-body-semibold text-caption text-muted">Votes this week</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} className="-mx-gutter" contentContainerClassName="gap-1.5 px-gutter">
        {rows.map(({ identity, now, more }) => {
          const acc = accentFor(p, identity.accent);
          return (
            <Pressable
              key={identity.id}
              onPress={() => router.push(`/identity/${identity.id}`)}
              accessibilityRole="button"
              accessibilityLabel={`${identity.name}: ${now} ${now === 1 ? 'vote' : 'votes'} this week${more > 0 ? `, ${more} more than last week` : ''}`}
              className="flex-row items-center gap-1.5 rounded-pill px-3 py-1.5"
              style={{ backgroundColor: acc.tint }}>
              <Text className="font-body-bold text-[13px] leading-4" style={{ color: acc.deep }}>
                {identity.name} · {now}
              </Text>
              {more > 0 ? (
                <Text className="font-body-semibold text-[12px] leading-4" style={{ color: acc.deep }}>
                  +{more}
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
