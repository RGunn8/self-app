import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { Text, View } from 'react-native';

import { systemsRepo } from '@/features/systems/repo';
import { useSystemViews } from '@/features/systems/views';
import { toast } from '@/shared/components/toast';
import { Button, Card, Overline } from '@/shared/components/ui';
import { today } from '@/shared/lib/dates';
import { useData } from '@/shared/store/data';
import { useShallow } from 'zustand/react/shallow';
import { accentFor, useTheme } from '@/shared/theme';

/** After a missed expected session, Today leads with the minimum that still counts. */
export function GetBackOnCard() {
  const p = useTheme();
  const identities = useData((s) => s.identities);
  const dayKey = useData((s) => s.day);
  const plannedToday = useData(
    useShallow((s) => {
      const ids: string[] = [];
      for (const x of s.plans) {
        if (x.kind === 'system' && x.systemId && x.day === dayKey && x.status === 'planned') ids.push(x.systemId);
      }
      return ids;
    }),
  );
  const plannedSet = new Set(plannedToday);
  const views = useSystemViews().filter((v) => v.returnDay && !plannedSet.has(v.system.id));
  if (views.length === 0) return null;

  return (
    <View className="gap-3">
      {views.map((view) => {
        const host = identities.find((i) => view.identityIds.includes(i.id) && i.archivedAt === null) ?? identities[0];
        const acc = accentFor(p, host?.accent);
        const line = view.missedTwice ? 'Two sessions slipped. Today only needs the minimum.' : 'Yesterday slipped. Today only needs the minimum.';
        return (
          <Card key={view.system.id} tint={acc.tint} className="gap-2">
            <Overline>Get back on</Overline>
            <Text className="font-heading text-heading-card text-ink">{view.system.name}</Text>
            {host ? <Text className="font-body text-caption text-muted">{host.name}</Text> : null}
            <Text className="font-body text-body-sm text-muted">{line}</Text>
            <Text className="font-body text-body-md text-ink">{view.system.cue}</Text>
            <Text className="font-body-semibold text-label text-ink">Minimum · {view.minimum}</Text>
            <Button
              label="Do the minimum"
              onPress={() => {
                const { completionId } = systemsRepo.markDone(view.system.id, today(), [], 'minimum');
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                toast(`Minimum done. ${view.minimum} still counts.`, { label: 'Undo', onPress: () => systemsRepo.undo(completionId) });
              }}
            />
            <Button
              kind="secondary"
              label="Run the full system"
              onPress={() => router.push({ pathname: '/system/[id]', params: { id: view.system.id, fromIdentityId: host?.id ?? '' } })}
            />
          </Card>
        );
      })}
    </View>
  );
}
