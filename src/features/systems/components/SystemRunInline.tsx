import { router } from 'expo-router';
import { Check } from 'lucide-react-native';
import { Pressable, Text, View } from 'react-native';

import { completeSystemSession, toggleSystemStep } from '@/features/systems/actions';
import { StepProgress } from '@/features/systems/components/StepProgress';
import { useDayDraft } from '@/features/systems/dayDraft';
import type { CompletionLevel } from '@/features/systems/model';
import { useSystemView } from '@/features/systems/views';
import { Button, HeaderAction, ICON_STROKE, Row } from '@/shared/components/ui';
import { today } from '@/shared/lib/dates';
import { useData } from '@/shared/store/data';
import { accentFor, useTheme } from '@/shared/theme';

/** Checklist under a today system plan — same draft and completion as SystemScreen. */
export function SystemRunInline({ systemId, day, identityIds }: { systemId: string; day: string; identityIds: string[] }) {
  const p = useTheme();
  const dayKey = useData((s) => s.day);
  const metrics = useData((s) => s.metrics);
  const identities = useData((s) => s.identities);
  const view = useSystemView(systemId);
  const checked = useDayDraft(systemId, day);

  if (!systemId || day !== dayKey || dayKey !== today() || !view || view.todayCompletion) return null;

  const { system, steps, minimum, returnDay, missedTwice } = view;
  const host = identityIds.map((id) => identities.find((i) => i.id === id && i.archivedAt === null)).find(Boolean);
  const acc = accentFor(p, host?.accent);
  const metricName = (mid: string | null) => metrics.find((m) => m.id === mid)?.name;
  const checkedCount = checked.length;

  const markDone = (how: CompletionLevel) => completeSystemSession(system.id, day, how, checked, system.name, minimum);

  return (
    <View className="gap-3 bg-card px-4 pb-4 pt-1">
      {returnDay ? (
        <View className="gap-0.5 rounded-md px-3 py-2" style={{ backgroundColor: acc.tint }}>
          <Text className="font-body-semibold text-label" style={{ color: acc.deep }}>
            {missedTwice ? 'Two sessions slipped' : 'Yesterday slipped'}
          </Text>
          <Text className="font-body text-caption text-muted">Today only needs the minimum.</Text>
        </View>
      ) : null}

      <Row className="justify-between">
        <Text className="font-body-bold text-overline uppercase text-muted">Steps</Text>
        <Text className="font-body-semibold text-caption text-muted">
          {checkedCount} of {steps.length}
        </Text>
      </Row>
      <StepProgress total={steps.length} done={checkedCount} color={acc.base} track={acc.tint} />

      {steps.map((st) => {
        const on = checked.includes(st.id);
        const logs = metricName(st.metricId);
        return (
          <Pressable
            key={st.id}
            onPress={() => toggleSystemStep(systemId, day, checked, st.id, false)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            className="flex-row items-center gap-3 py-1.5">
            <View
              className="h-6 w-6 items-center justify-center rounded-full border-2"
              style={{ borderColor: on ? acc.base : p.neutral[400], backgroundColor: on ? acc.base : 'transparent' }}>
              {on ? <Check size={14} color={p.neutral[100]} strokeWidth={ICON_STROKE} /> : null}
            </View>
            <View className="flex-1">
              <Text className="font-body-semibold text-label text-ink">{st.name}</Text>
              {logs ? <Text className="font-body text-caption text-muted">Counts toward {logs}</Text> : null}
            </View>
          </Pressable>
        );
      })}

      <View className="gap-2">
        {returnDay ? (
          <>
            <Button label="Do the minimum" onPress={() => markDone('minimum')} />
            <Button kind="secondary" label="Run the full system" disabled={checkedCount === 0} onPress={() => markDone('full')} />
          </>
        ) : (
          <>
            <Button label="Mark done for today" disabled={checkedCount === 0} onPress={() => markDone('full')} />
            <Button kind="secondary" label="Do the minimum" onPress={() => markDone('minimum')} />
          </>
        )}
        <Text className="font-body text-caption text-muted text-center">
          {returnDay
            ? 'The minimum is a real vote. Check steps only if you run the full system.'
            : 'Check off what you did. Only checked steps log. The minimum still counts.'}
        </Text>
      </View>

      <Row className="justify-end">
        <HeaderAction
          label="System details"
          onPress={() => router.push({ pathname: '/system/[id]', params: { id: system.id, fromIdentityId: host?.id ?? '' } })}
        />
      </Row>
    </View>
  );
}