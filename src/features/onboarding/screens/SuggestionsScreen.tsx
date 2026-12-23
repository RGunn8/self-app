import { router } from 'expo-router';
import { Check } from 'lucide-react-native';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FREE_IDENTITIES } from '@/features/billing/domain';
import { openPaywall, usePro } from '@/features/billing/views';
import { PRIORITIES } from '@/features/identities/views';
import { goalText } from '@/features/metrics/components/MetricCard';
import { createFromSuggestions } from '@/features/onboarding/actions';
import { OnboardingProgress } from '@/features/onboarding/components/OnboardingProgress';
import { requestIdentities, toggleIdentity, toggleTracker, trackerToggleKey, useWho } from '@/features/onboarding/whoStore';
import { Avatar, Button, Card, EmptyState, ICON_STROKE, Pill, Row, Skeleton } from '@/shared/components/ui';
import { cx } from '@/shared/lib/cx';
import { useData } from '@/shared/store/data';
import { accentFor, space, useTheme } from '@/shared/theme';

function Tick({ on, color }: { on: boolean; color: string }) {
  const p = useTheme();
  return (
    <View
      className={cx('h-6 w-6 items-center justify-center rounded-full', !on && 'border-2 border-neutral-400')}
      style={on ? { backgroundColor: color } : null}>
      {on ? <Check size={14} color={p.onAccent} strokeWidth={ICON_STROKE} /> : null}
    </View>
  );
}

const toCheckin = () => router.push('/onboarding/checkin');

/** The identities suggested from what they wrote. Everything starts kept; tap to drop what isn't them. */
export default function SuggestionsScreen() {
  const p = useTheme();
  const insets = useSafeAreaInsets();
  const { status, identities, source, droppedIdentities, droppedTrackers } = useWho();
  const userName = useData((s) => s.settings.userName);
  const keptIdentity = (i: number) => !droppedIdentities.has(i);
  const keptTracker = (i: number, t: { name: string }) => !droppedTrackers.has(trackerToggleKey(i, t));
  const count = identities.filter((_, i) => keptIdentity(i)).length;
  // Free accounts keep up to three identities; Pro keeps them all.
  const pro = usePro();
  const overFree = !pro && count > FREE_IDENTITIES;

  const create = () => {
    createFromSuggestions(identities, keptIdentity, keptTracker);
    toCheckin();
  };

  return (
    <View className="flex-1 bg-bg" style={{ paddingTop: insets.top + space.xl }}>
      <ScrollView contentContainerClassName="px-gutter gap-section" contentContainerStyle={{ paddingBottom: space.xl }}>
        <OnboardingProgress step="suggestions" />
        <View className="gap-2">
          <Text className="font-heading text-display-md text-ink">{status === 'ready' ? 'Here’s who we heard' : 'Reading what you wrote…'}</Text>
          <Text className="font-body text-body-md text-muted">
            {status === 'ready'
              ? `${source === 'templates' ? 'Matched from the words you used. ' : ''}Keep what sounds like you and tap to drop the rest. Start small: these can run on their own before you add more.`
              : 'Turning it into identities and a few things to track for each.'}
          </Text>
        </View>

        {status === 'loading' ? (
          <View className="gap-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} height={170} radius={28} />
            ))}
          </View>
        ) : null}

        {status === 'limit' ? (
          <EmptyState
            title="You’ve used your free suggestions"
            body="Carry on and create your identities yourself in a moment, or get Self Pro for suggestions whenever you want them."
            action={<Button kind="secondary" label="See Self Pro" onPress={() => openPaywall('onboarding')} />}
          />
        ) : null}

        {status === 'unavailable' ? (
          <EmptyState
            title="Couldn’t suggest identities right now"
            body="You can try again, or carry on and create your identities yourself in a moment."
            action={<Button kind="secondary" label="Try again" onPress={() => requestIdentities(userName, true)} />}
          />
        ) : null}

        {status === 'ready'
          ? identities.map((identity, i) => {
              const acc = accentFor(p, identity.accent);
              const on = keptIdentity(i);
              const priority = PRIORITIES.find((x) => x.key === identity.priority)?.label ?? '';
              return (
                <Card key={`${i}:${identity.name}`} tint={on ? acc.tint : undefined} className={cx('gap-3', !on && 'opacity-60')}>
                  <Pressable onPress={() => toggleIdentity(i)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} className="gap-2">
                    <Row className="justify-between">
                      <Row className="flex-1 gap-3">
                        <Avatar marker={identity.marker} tint={p.card} size={40} />
                        <View className="flex-1 gap-1">
                          <Text numberOfLines={1} className="font-heading text-heading-card text-ink">
                            {identity.name}
                          </Text>
                          <Pill label={priority} bg={on ? p.card : p.chip} fg={acc.deep} />
                        </View>
                      </Row>
                      <Tick on={on} color={acc.base} />
                    </Row>
                    {identity.description ? <Text className="font-body text-body-sm text-ink">{identity.description}</Text> : null}
                  </Pressable>
                  {on ? (
                    <View className="gap-1 rounded-md bg-card p-2">
                      {identity.trackers.map((t) => {
                        const keep = keptTracker(i, t);
                        return (
                          <Pressable
                            key={t.name}
                            onPress={() => toggleTracker(trackerToggleKey(i, t))}
                            accessibilityRole="checkbox"
                            accessibilityState={{ checked: keep }}
                            className="flex-row items-center gap-3 rounded-sm px-2 py-2 active:bg-chip">
                            <View className="flex-1 gap-0.5">
                              <Text className={cx('font-body-semibold text-body-sm', keep ? 'text-ink' : 'text-muted line-through')}>{t.name}</Text>
                              <Text className="font-body text-caption text-muted">{goalText(t)}</Text>
                            </View>
                            <Tick on={keep} color={acc.base} />
                          </Pressable>
                        );
                      })}
                    </View>
                  ) : null}
                </Card>
              );
            })
          : null}
      </ScrollView>

      <View className="gap-1 px-gutter pt-3" style={{ paddingBottom: insets.bottom + space.lg }}>
        {status === 'ready' && overFree ? (
          <Row className="justify-between pb-2">
            <Text className="flex-1 font-body text-caption text-muted">Free accounts keep up to {FREE_IDENTITIES}. Drop one, or keep them all with Pro.</Text>
            <Pressable onPress={() => openPaywall('identities')} accessibilityRole="button" hitSlop={8}>
              <Text className="font-body-bold text-label text-accent-text">Keep all</Text>
            </Pressable>
          </Row>
        ) : null}
        {status === 'ready' ? (
          <Button
            label={overFree ? `Keep up to ${FREE_IDENTITIES} on free` : count ? `Create ${count} ${count === 1 ? 'identity' : 'identities'}` : 'Pick at least one'}
            disabled={!count || overFree}
            onPress={create}
          />
        ) : null}
        <Pressable onPress={status === 'ready' ? () => router.back() : toCheckin} accessibilityRole="button" className="items-center py-3">
          <Text className="font-body text-body-sm text-muted">{status === 'ready' ? 'Start over' : 'Continue without'}</Text>
        </Pressable>
      </View>
    </View>
  );
}
