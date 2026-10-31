// Who has Self Pro, on this device. The server's entitlement is the source of truth (it already
// counts demo accounts and test deployments as Pro); a purchase made a moment ago counts too,
// before RevenueCat's webhook has reached the server.
import { router } from 'expo-router';
import { create } from 'zustand';

import { isPro, type ProFeature } from '@/features/billing/domain';
import { useData } from '@/shared/store/data';

/** Set by purchases.ts from RevenueCat's local customer info right after a purchase or restore. */
export const useLocalPro = create<{ active: boolean }>(() => ({ active: false }));

export const isProNow = () => useLocalPro.getState().active || isPro(useData.getState().entitlement, Date.now());

export function usePro(): boolean {
  const local = useLocalPro((s) => s.active);
  const server = useData((s) => isPro(s.entitlement, Date.now()));
  return local || server;
}

export const openPaywall = (feature: ProFeature) => router.push({ pathname: '/paywall', params: { feature } });

/** True when the person has Pro; otherwise opens the paywall for that feature and returns false. */
export function requirePro(feature: ProFeature): boolean {
  if (isProNow()) return true;
  openPaywall(feature);
  return false;
}
