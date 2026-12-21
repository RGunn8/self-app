import { router, useLocalSearchParams } from 'expo-router';
import { Check } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, Text, View } from 'react-native';

import type { ProFeature } from '@/features/billing/domain';
import { loadOffer, type ProOffer, type ProPackage, purchase, restore } from '@/features/billing/purchases';
import { usePro } from '@/features/billing/views';
import { toast } from '@/shared/components/toast';
import { Button, Card, HeaderAction, ICON_STROKE, NavHeader, Overline, Pill, Row, Screen, Skeleton } from '@/shared/components/ui';
import { cx } from '@/shared/lib/cx';
import { useTheme } from '@/shared/theme';

// Required on a subscription paywall by App Store review. Replace with the published pages.
const TERMS_URL = 'https://example.com/terms';
const PRIVACY_URL = 'https://example.com/privacy';

const HEADLINES: Record<ProFeature, { title: string; body: string }> = {
  onboarding: { title: 'Go all in on who you’re becoming', body: 'Self is free to use. Pro adds everything below.' },
  identities: { title: 'Room for everyone you’re becoming', body: 'Free accounts have up to 3 identities. Pro has no limit.' },
  trackers: { title: 'Targets from your trackers', body: 'Pick the trackers that would make today a step forward, and watch them fill in as you log.' },
  suggestions: { title: 'Know what to track, right away', body: 'Get suggested trackers for every identity you create.' },
  insights: { title: 'See what really helps', body: 'The patterns behind your best weeks, and the milestones along the way.' },
};

const FEATURES = [
  { title: 'Unlimited identities', sub: 'Free includes 3' },
  { title: 'Targets from trackers', sub: 'Hit them and your evening rating gets a head start' },
  { title: 'Suggested trackers', sub: 'For every identity you create' },
  { title: 'What helps & milestones', sub: 'The patterns behind your best weeks' },
];

function PackageOption({ pkg, selected, onPress }: { pkg: ProPackage; selected: boolean; onPress: () => void }) {
  const p = useTheme();
  const annual = pkg.kind === 'annual';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      className={cx('gap-1 rounded-md border-[1.5px] px-4 py-3', selected ? 'border-accent bg-card' : 'border-field-border')}>
      <Row className="justify-between">
        <Text className="font-body-bold text-body-md text-ink">{annual ? 'Yearly' : 'Monthly'}</Text>
        {annual ? <Pill label="Best value" bg={p.accent} fg={p.onAccent} /> : null}
      </Row>
      <Text className="font-body-semibold text-body-sm text-ink">
        {pkg.price}
        {annual ? ' / year' : ' / month'}
        {pkg.perMonth ? <Text className="font-body text-muted"> · {pkg.perMonth} / month</Text> : null}
      </Text>
      {pkg.trialDays ? <Text className="font-body text-caption text-muted">{pkg.trialDays} days free, then {pkg.price} a {annual ? 'year' : 'month'}</Text> : null}
    </Pressable>
  );
}

/** Self Pro: what it adds, the plans from the store, and always a way to carry on free. */
export default function PaywallScreen() {
  const { feature } = useLocalSearchParams<{ feature?: ProFeature }>();
  const p = useTheme();
  const pro = usePro();
  const headline = HEADLINES[feature && feature in HEADLINES ? feature : 'onboarding'];
  const [offer, setOffer] = useState<ProOffer | null | 'loading'>('loading');
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    loadOffer()
      .then((o) => {
        setOffer(o);
        setSelected(o?.packages.find((x) => x.kind === 'annual')?.id ?? o?.packages[0]?.id ?? null);
      })
      .catch(() => setOffer(null));
  }, []);

  const chosen = offer && offer !== 'loading' ? offer.packages.find((x) => x.id === selected) : undefined;

  const buy = async () => {
    if (!chosen) return;
    setBusy(true);
    const result = await purchase(chosen.id);
    setBusy(false);
    if (result === 'purchased') {
      toast('Welcome to Self Pro');
      router.back();
    } else if (result === 'failed') toast('The purchase didn’t go through. You haven’t been charged.');
  };

  const onRestore = async () => {
    setBusy(true);
    const back = await restore().catch(() => false);
    setBusy(false);
    toast(back ? 'Self Pro restored' : 'No Self Pro purchase found for this Apple ID');
    if (back) router.back();
  };

  return (
    <Screen modal header={<NavHeader back={false} right={<HeaderAction label="Close" onPress={() => router.back()} />} />}>
      <View className="gap-2">
        <Overline color={p.accentText}>Self Pro</Overline>
        <Text className="font-heading text-display-md text-ink">{headline.title}</Text>
        <Text className="font-body text-body-md text-muted">{headline.body}</Text>
      </View>

      <Card className="gap-3">
        {FEATURES.map((f) => (
          <Row key={f.title} className="items-start gap-3">
            <View className="mt-0.5 h-6 w-6 items-center justify-center rounded-full bg-accent">
              <Check size={14} color={p.onAccent} strokeWidth={ICON_STROKE} />
            </View>
            <View className="flex-1">
              <Text className="font-body-bold text-body-sm text-ink">{f.title}</Text>
              <Text className="font-body text-caption text-muted">{f.sub}</Text>
            </View>
          </Row>
        ))}
      </Card>

      {pro ? (
        <Card className="gap-1">
          <Text className="font-body-bold text-body-md text-ink">You have Self Pro</Text>
          <Text className="font-body text-body-sm text-muted">Everything above is unlocked. Manage your subscription in Settings.</Text>
        </Card>
      ) : offer === 'loading' ? (
        <View className="gap-3">
          <Skeleton height={86} radius={20} />
          <Skeleton height={64} radius={20} />
        </View>
      ) : offer === null || offer.packages.length === 0 ? (
        <Card className="gap-1">
          <Text className="font-body-bold text-body-md text-ink">Subscriptions aren’t available right now</Text>
          <Text className="font-body text-body-sm text-muted">Please try again later. Everything free keeps working.</Text>
        </Card>
      ) : (
        <View className="gap-3">
          {offer.packages.map((pkg) => (
            <PackageOption key={pkg.id} pkg={pkg} selected={pkg.id === selected} onPress={() => setSelected(pkg.id)} />
          ))}
          <Button label={chosen?.trialDays ? `Start my ${chosen.trialDays} free days` : 'Continue'} disabled={!chosen} loading={busy} onPress={buy} />
          <Text className="text-center font-body text-caption text-muted">
            {chosen?.trialDays
              ? `Free for ${chosen.trialDays} days, then ${chosen.price} a ${chosen.kind === 'annual' ? 'year' : 'month'}. `
              : chosen
                ? `${chosen.price} a ${chosen.kind === 'annual' ? 'year' : 'month'}. `
                : ''}
            Renews automatically until cancelled; cancel anytime in your Apple ID settings, at least 24 hours before renewal.
          </Text>
        </View>
      )}

      <View className="gap-1">
        {!pro ? <Button kind="ghost" label="Continue with free" onPress={() => router.back()} /> : null}
        <Row className="justify-center gap-4">
          <HeaderAction label="Restore" onPress={onRestore} />
          <HeaderAction label="Terms" onPress={() => Linking.openURL(TERMS_URL)} />
          <HeaderAction label="Privacy" onPress={() => Linking.openURL(PRIVACY_URL)} />
        </Row>
        {busy ? <ActivityIndicator color={p.textMuted} /> : null}
      </View>
    </Screen>
  );
}
