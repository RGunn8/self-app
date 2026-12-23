// Derived, read-only system views over the snapshot. Nothing here is stored.
import { useMemo } from 'react';

import { adherence, type Adherence, completionLevel, minimumOf, recoveryFor, type RecoveryData } from '@/features/systems/domain';
import { today } from '@/shared/lib/dates';
import { type Snapshot, useData } from '@/shared/store/data';

export interface SystemView {
  system: Snapshot['systems'][number];
  steps: Snapshot['steps'];
  identityIds: string[];
  completionDays: string[];
  adherence: Adherence;
  todayCompletion: Snapshot['completions'][number] | undefined;
  minimum: string;
  returnDay: boolean;
  missedTwice: boolean;
}

export const recoveryDataOf = (s: Snapshot): RecoveryData => ({
  systems: s.systems,
  systemIdentities: s.systemIdentities,
  completions: s.completions,
  identities: s.identities,
  pauses: s.pauses,
  plans: s.plans,
});

export function useSystemView(systemId: string | null | undefined): SystemView | undefined {
  const views = useSystemViews();
  return useMemo(() => (systemId ? views.find((v) => v.system.id === systemId) : undefined), [views, systemId]);
}

export function useSystemViews(identityId?: string): SystemView[] {
  const s = useData();
  return useMemo(() => {
    const t = today();
    const data = recoveryDataOf(s);
    return s.systems
      .filter((system) => !!system?.id)
      .map((system) => {
        const identityIds = s.systemIdentities
          .filter((x) => x?.systemId === system.id && x.identityId)
          .map((x) => x.identityId);
        const completions = s.completions.filter((c) => c.systemId === system.id);
        const completionDays = [...new Set(completions.map((c) => c.date))];
        const steps = s.steps.filter((st) => st?.id && st.systemId === system.id);
        const recovery = recoveryFor(system, data, t);
        return {
          system,
          steps,
          identityIds,
          completionDays,
          adherence: adherence(system, completionDays, t, {
            levels: recovery.levels,
            expectedDays: recovery.expected,
            returnRate: recovery.stats,
          }),
          todayCompletion: completions.find((c) => c.date === t),
          minimum: minimumOf(system, steps),
          returnDay: recovery.returnDay,
          missedTwice: recovery.missedTwice,
        };
      })
      .filter((v) => !identityId || v.identityIds.includes(identityId));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.version, identityId]);
}

export const todayLevel = (view: SystemView) => completionLevel(view.todayCompletion);
