// The app's side of buying Self Pro. RevenueCat's SDK (react-native-purchases) plugs in here once
// the RevenueCat project and App Store products exist; until then purchasing reports
// "not set up" and the paywall says so. Everything else (gates, Settings) works against this.
export interface ProPackage {
  id: string;
  kind: 'annual' | 'monthly';
  /** Localised, from the store: never hard-coded. */
  price: string;
  /** Annual only: the price per month, for comparison. */
  perMonth: string | null;
  /** Days of free trial this person is eligible for, if any. */
  trialDays: number | null;
}

export interface ProOffer {
  packages: ProPackage[];
}

export type PurchaseResult = 'purchased' | 'cancelled' | 'failed';

/** The packages to show, or null when purchases aren't available (not set up, offline). */
export async function loadOffer(): Promise<ProOffer | null> {
  return null;
}

export async function purchase(_packageId: string): Promise<PurchaseResult> {
  return 'failed';
}

/** Restore an earlier purchase; true when Pro came back. */
export async function restore(): Promise<boolean> {
  return false;
}

export const purchasesConfigured = () => false;
