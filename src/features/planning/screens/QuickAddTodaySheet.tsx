import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Text } from 'react-native';
import { addCapturedPlan } from '@/features/planning/actions';
import { Button, Chip, Field, Input, NavHeader, Row, Screen } from '@/shared/components/ui';
import { today } from '@/shared/lib/dates';
import { paramString } from '@/shared/lib/routeParams';
import { useData } from '@/shared/store/data';
import { accentFor, useTheme } from '@/shared/theme';

/** Add one intention for a day without the full Plan day flow. */
export default function QuickAddTodaySheet() {
  const day = paramString(useLocalSearchParams<{ day?: string }>().day) ?? today();
  const p = useTheme();
  const identities = useData((s) => s.identities.filter((i) => i.archivedAt === null));
  const [title, setTitle] = useState('');
  const [identityId, setIdentityId] = useState<string | null>(identities.length === 1 ? identities[0].id : null);

  const canSave = title.trim().length > 0 && identityId !== null;

  const save = () => {
    const id = addCapturedPlan({ title: title.trim(), day, time: null, identityId });
    if (!id) return;
    router.back();
  };

  const label = useMemo(() => (day === today() ? 'today' : day), [day]);

  return (
    <Screen modal header={<NavHeader title="Add for today" />}>
      <Text className="font-heading text-heading-card text-ink">Something for {label}</Text>
      <Text className="font-body text-body-sm text-muted">One line is enough. It belongs to an identity and expires at the end of the day.</Text>
      <Field label="What">
        <Input value={title} onChangeText={setTitle} placeholder="e.g. Call mom" autoFocus />
      </Field>
      {identities.length > 1 ? (
        <Field label="For who">
          <Row className="flex-wrap gap-2">
            {identities.map((i) => (
              <Chip
                key={i.id}
                label={i.name}
                selected={identityId === i.id}
                onPress={() => setIdentityId(i.id)}
                tint={accentFor(p, i.accent).base}
              />
            ))}
          </Row>
        </Field>
      ) : null}
      <Button label="Add" disabled={!canSave} onPress={save} />
    </Screen>
  );
}