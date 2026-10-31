// Creating what was kept from the onboarding suggestions.
import { identitiesRepo } from '@/features/identities/repo';
import { type SuggestedIdentity, trackerKey } from '@/features/identities/suggestions';
import { metricsRepo } from '@/features/metrics/repo';

/**
 * Create the kept identities, each linked to its kept trackers. A tracker kept under two identities
 * is created once and linked to both. Returns how many identities were created.
 */
export function createFromSuggestions(identities: SuggestedIdentity[], keepIdentity: (i: number) => boolean, keepTracker: (i: number, t: { name: string }) => boolean): number {
  const metricIds = new Map<string, string>();
  let created = 0;
  identities.forEach((identity, i) => {
    if (!keepIdentity(i)) return;
    const links = identity.trackers
      .filter((t) => keepTracker(i, t))
      .map((t) => {
        const key = trackerKey(t);
        if (!metricIds.has(key)) metricIds.set(key, metricsRepo.create(t));
        return { metricId: metricIds.get(key)!, weight: t.weight };
      });
    identitiesRepo.create(
      { name: identity.name, description: identity.description, priority: identity.priority, marker: identity.marker, accent: identity.accent },
      links,
    );
    created++;
  });
  return created;
}
