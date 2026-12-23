import { router } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { Pressable, Text, View } from 'react-native';

import { createIdentity } from '@/features/identities/actions';
import { SystemCard } from '@/features/systems/components/SystemCard';
import { useSystemViews } from '@/features/systems/views';
import { Button, EmptyState, ICON_STROKE, Row, Screen } from '@/shared/components/ui';
import { useData } from '@/shared/store/data';
import { accentFor, useTheme } from '@/shared/theme';

/** Systems: each identity's routines, with the cue, the cadence, and whether they are holding. */
export default function SystemsScreen() {
  const p = useTheme();
  const views = useSystemViews();
  const identities = useData((s) => s.identities).filter((i) => i?.id && i.archivedAt === null);
  const defaultIdentityId = identities[0]?.id;
  const hostOf = (ids: string[]) => identities.find((i) => ids.includes(i.id)) ?? identities[0];

  return (
    <Screen contentContainerClassName="pt-3" bottomInset={80}>
      <Row className="justify-between gap-3">
        <View className="flex-1 gap-1">
          <Text className="font-body text-body-sm text-muted">Cue, minimum, schedule</Text>
          <Text className="font-heading text-display-lg text-ink">Systems</Text>
        </View>
        {identities.length ? (
          <Pressable
            onPress={() => defaultIdentityId && router.push({ pathname: '/system-form', params: { identityId: defaultIdentityId } })}
            accessibilityRole="button"
            accessibilityLabel="New system"
            className="h-10 w-10 items-center justify-center rounded-full bg-chip active:bg-neutral-300">
            <Plus size={20} color={p.text} strokeWidth={ICON_STROKE} />
          </Pressable>
        ) : null}
      </Row>
      <Text className="font-body text-body-md text-muted">
        A system is how a goal happens without willpower. Open one to log a rep, or see whether the last four weeks held.
      </Text>
      {views.length === 0 ? (
        <EmptyState
          title={identities.length ? 'Build the first system' : 'Start with an identity'}
          body={
            identities.length
              ? 'Give a tracker a cue, a smallest version that still counts, and the days it belongs on.'
              : 'Systems belong to who you’re becoming. Create an identity first.'
          }
          action={
            identities.length ? (
              <Button label="New system" onPress={() => defaultIdentityId && router.push({ pathname: '/system-form', params: { identityId: defaultIdentityId } })} />
            ) : (
              <Button label="Create an identity" onPress={createIdentity} />
            )
          }
        />
      ) : (
        <View className="gap-3">
          {views.map((view) => {
            const host = hostOf(view.identityIds);
            const acc = accentFor(p, host?.accent);
            return <SystemCard key={view.system.id} view={view} accent={acc} identityId={host?.id ?? ''} />;
          })}
        </View>
      )}
    </Screen>
  );
}
