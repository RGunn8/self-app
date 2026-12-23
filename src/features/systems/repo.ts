// All writes for this feature go through here.
import { randomUUID } from 'expo-crypto';

import type { CompletionLevel, Frequency } from '@/features/systems/model';
import { push } from '@/shared/db/client';
import type { Op } from '@/shared/db/ops';
import { removed, stamp, touched } from '@/shared/db/rows';
import { today } from '@/shared/lib/dates';
import { useData } from '@/shared/store/data';

export interface SystemInput {
  name: string;
  cue: string;
  minimum: string;
  frequency: Frequency;
  timesPerWeek: number;
  steps: { id?: string; name: string; metricId: string | null }[];
  identityIds: string[];
}

export const systemsRepo = {
  save(input: SystemInput, id?: string) {
    const identityIds = input.identityIds.filter((x) => typeof x === 'string' && x.length > 0);
    const systemId = id ?? randomUUID();
    const s = useData.getState();
    const now = Date.now();
    const fields = {
      name: input.name.trim(),
      cue: input.cue.trim(),
      minimum: input.minimum.trim() || null,
      frequency: input.frequency,
      timesPerWeek: input.frequency === 'weekly' ? input.timesPerWeek : input.frequency === 'daily' ? 7 : 0,
      updatedAt: now,
    };
    const ops: Op[] = [
      id
        ? { op: 'patch', table: 'systems', id, set: fields }
        : { op: 'insert', table: 'systems', row: { id: systemId, createdAt: now, description: null, deletedAt: null, ...fields } },
    ];

    // Steps: keep ids for steps that survive, so in-progress checks still match.
    const keep = input.steps.map((x) => x.id).filter((x): x is string => !!x);
    const existing = s.steps.filter((x) => x.systemId === systemId);
    for (const x of existing) if (!keep.includes(x.id)) ops.push({ op: 'patch', table: 'system_steps', id: x.id, set: removed() });
    input.steps.forEach((x, position) => {
      if (x.id && existing.some((e) => e.id === x.id)) {
        ops.push({
          op: 'patch',
          table: 'system_steps',
          id: x.id,
          set: { name: x.name.trim(), metricId: x.metricId ?? null, position, ...touched() },
        });
      } else {
        ops.push({
          op: 'insert',
          table: 'system_steps',
          row: { ...stamp(), systemId, name: x.name.trim(), metricId: x.metricId ?? null, position },
        });
      }
    });

    const links = s.systemIdentities.filter((l) => l.systemId === systemId);
    for (const l of links) {
      if (!input.identityIds.includes(l.identityId)) ops.push({ op: 'patch', table: 'system_identities', id: l.id, set: removed() });
    }
    for (const identityId of identityIds) {
      if (!links.some((l) => l.identityId === identityId)) ops.push({ op: 'insert', table: 'system_identities', row: { ...stamp(), systemId, identityId } });
    }
    push(ops);
    return systemId;
  },
  /** Deletes the system, its steps and joins; entries it logged are kept. */
  remove(id: string) {
    const gone = removed();
    push([
      { op: 'patch', table: 'systems', id, set: gone },
      { op: 'patchWhere', table: 'system_steps', where: { systemId: id, deletedAt: null }, set: gone },
      { op: 'patchWhere', table: 'system_identities', where: { systemId: id, deletedAt: null }, set: gone },
    ]);
  },
  /**
   * Mark done: one completion plus an entry for each logged step that points at a manual metric.
   * A minimum completion logs every linked metric at its default amount, so showing up still votes.
   * Returns the completion id and the metric ids that were logged.
   */
  markDone(systemId: string, day: string, checkedStepIds: string[], level: CompletionLevel = 'full') {
    const s = useData.getState();
    const completionId = randomUUID();
    const now = Date.now();
    const ops: Op[] = [{ op: 'insert', table: 'system_completions', row: { id: completionId, createdAt: now, updatedAt: now, deletedAt: null, systemId, date: day, level } }];
    const steps = s.steps.filter((x) => x.systemId === systemId);
    const metricIds = new Set(
      (level === 'minimum' ? steps : steps.filter((x) => checkedStepIds.includes(x.id))).filter((x) => x.metricId).map((x) => x.metricId!),
    );
    const loggedAt = day === today() ? now : new Date(`${day}T12:00:00`).getTime();
    const logged: string[] = [];
    for (const m of s.metrics) {
      if (!metricIds.has(m.id) || m.source !== 'manual') continue;
      ops.push({ op: 'insert', table: 'entries', row: { ...stamp(), metricId: m.id, value: m.defaultAmount, loggedAt, source: 'manual', systemCompletionId: completionId } });
      logged.push(m.id);
    }
    push(ops);
    return { completionId, logged };
  },
  /** Undo deletes the completion and the entries it logged. */
  undo(completionId: string) {
    const gone = removed();
    push([
      { op: 'patch', table: 'system_completions', id: completionId, set: gone },
      { op: 'patchWhere', table: 'entries', where: { systemCompletionId: completionId, deletedAt: null }, set: gone },
    ]);
  },
};
