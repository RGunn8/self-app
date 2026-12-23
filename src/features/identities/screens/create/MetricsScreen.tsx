import { router } from 'expo-router';
import { Check, Plus } from 'lucide-react-native';
import { useEffect } from 'react';
import { Text, View } from 'react-native';

import { ProTeaser } from '@/features/billing/components/ProTeaser';
import { usePro } from '@/features/billing/views';
import { useCreateDraft } from '@/features/identities/createDraft';
import { WEIGHT_LABEL } from '@/features/identities/domain';
import { identitiesRepo } from '@/features/identities/repo';
import type { SuggestedTracker } from '@/features/identities/suggestions';
import { requestSuggestions, useSuggestions } from '@/features/identities/suggestionsStore';
import { goalText, AGG_LABEL, SOURCE_LABEL } from '@/features/metrics/components/MetricCard';
import { metricsRepo } from '@/features/metrics/repo';
import { Button, ICON_STROKE, ListRow, NavHeader, Overline, Screen, Skeleton } from '@/shared/components/ui';
import { cx } from '@/shared/lib/cx';
import { useData } from '@/shared/store/data';
import { useTheme } from '@/shared/theme';

const SUGGESTED = 'suggested:';

function Toggle({ on }: { on: boolean }) {
  const p = useTheme();
  return (
    <View
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      className={cx('h-6 w-6 items-center justify-center rounded-full border-2', on ? 'border-selected bg-selected' : 'border-neutral-400')}>
      {on ? <Check size={14} color={p.onSelected} strokeWidth={ICON_STROKE} /> : <Plus size={14} color={p.textMuted} strokeWidth={ICON_STROKE} />}
    </View>
  );
}

/** Trackers suggested from the name and description; tap to add, tap again to drop. */
function Suggested({ name }: { name: string }) {
  const draft = useCreateDraft();
  const { status, items, source } = useSuggestions();
  if (status === 'unavailable' || status === 'idle' || (status === 'ready' && items.length === 0)) return null;

  const toggle = (s: SuggestedTracker, i: number) => {
    const tempId = `${SUGGESTED}${i}:${s.name}`;
    if (draft.newMetrics.some((m) => m.tempId === tempId)) return draft.removeMetric(tempId);
    const { why: _why, ...metric } = s;
    draft.addMetric({ ...metric, tempId });
  };

  return (
    <View className="gap-2">
      <Overline>Suggested for {name}</Overline>
      {status === 'loading' ? (
        <>
          <Text className="font-body text-caption text-muted">Finding trackers that fit…</Text>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} height={64} radius={20} />
          ))}
        </>
      ) : (
        items.map((s, i) => {
          const on = draft.newMetrics.some((m) => m.tempId === `${SUGGESTED}${i}:${s.name}`);
          return (
            <ListRow
              key={`${i}:${s.name}`}
              title={s.name}
              sub={`${goalText(s)} · ${s.why}`}
              onPress={() => toggle(s, i)}
              right={<Toggle on={on} />}
            />
          );
        })
      )}
      {status === 'ready' ? (
        <Text className="font-body text-caption text-muted">
          {source === 'templates' ? 'Common trackers for identities like this.' : 'Suggested for you.'} You can change targets any time.
        </Text>
      ) : null}
    </View>
  );
}

/** Step 3 of 3. Defines the identity through metrics: suggested, new or already tracked. */
export default function CreateMetrics() {
  const draft = useCreateDraft();
  const metrics = useData((s) => s.metrics);
  const links = useData((s) => s.links);
  const name = draft.name.trim();

  // Usually already asked for on step 1; this covers coming straight here or a failed request.
  // Suggestions are Self Pro; free accounts see what they'd get instead.
  const pro = usePro();
  useEffect(() => {
    if (pro) requestSuggestions(draft.name, draft.description);
  }, [pro, draft.name, draft.description]);

  const create = () => {
    const newLinks = draft.newMetrics.map((m) => ({ metricId: metricsRepo.create(m), weight: m.weight }));
    const linked = Object.entries(draft.linked).map(([metricId, weight]) => ({ metricId, weight }));
    const id = identitiesRepo.create(
      { name, description: draft.description, priority: draft.priority, marker: draft.marker, accent: draft.accent },
      [...newLinks, ...linked],
    );
    router.dismissAll();
    router.push(`/identity/${id}`);
  };

  return (
    <Screen modal header={<NavHeader title="3 of 3" right={null} />}>
      <View className="gap-2">
        <Text className="font-body-semibold text-label text-muted">
          {name}
        </Text>
        <Text className="font-heading text-display-md text-ink">What would make you feel like you’re living as {name.toLowerCase().startsWith('a ') ? name.slice(2) : name}?</Text>
      </View>
      {pro ? (
        <Suggested name={name} />
      ) : (
        <ProTeaser feature="suggestions" title={`Suggested trackers for ${name || 'this identity'}`} body="Get a few trackers that fit, with sensible targets, ready to add." />
      )}
      <View className="gap-2">
        {draft.newMetrics.filter((m) => !m.tempId.startsWith(SUGGESTED)).map((m) => (
          <ListRow
            key={m.tempId}
            title={m.name}
            sub={`${AGG_LABEL[m.aggregation]} · target ${goalText(m)} · ${WEIGHT_LABEL[m.weight]} weight · ${SOURCE_LABEL[m.source ?? 'manual']}`}
          />
        ))}
        <Button kind="dashed" label="+ Add something to track" onPress={() => router.push({ pathname: '/tracker-form', params: { kind: 'create' } })} />
      </View>
      {metrics.length ? (
        <View className="gap-2">
          <Overline>Already tracking</Overline>
          <Text className="font-body text-caption text-muted">
            Link a metric you already track. It won’t be duplicated.
          </Text>
          {metrics.map((m) => {
            const on = !!draft.linked[m.id];
            const n = new Set(links.filter((l) => l.metricId === m.id).map((l) => l.identityId)).size;
            return (
              <ListRow
                key={m.id}
                title={m.name}
                sub={`Supports ${n} ${n === 1 ? 'identity' : 'identities'} · ${SOURCE_LABEL[m.source]}`}
                onPress={() => draft.toggleLink(m.id)}
                right={<Toggle on={on} />}
              />
            );
          })}
        </View>
      ) : null}
      <Button label={`Create ${name}`} disabled={!name} onPress={create} />
    </Screen>
  );
}
