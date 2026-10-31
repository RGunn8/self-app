import { Text } from 'react-native';

import type { ProFeature } from '@/features/billing/domain';
import { openPaywall } from '@/features/billing/views';
import { Card, Pill, Row } from '@/shared/components/ui';
import { useTheme } from '@/shared/theme';

/** Where a Pro feature would be: what it does, in a line, and a tap to see Self Pro. */
export function ProTeaser({ feature, title, body }: { feature: ProFeature; title: string; body: string }) {
  const p = useTheme();
  return (
    <Card onPress={() => openPaywall(feature)} className="gap-1.5" tint={p.chip}>
      <Row className="justify-between">
        <Text className="flex-1 font-body-bold text-body-md text-ink">{title}</Text>
        <Pill label="Pro" bg={p.accent} fg={p.onAccent} />
      </Row>
      <Text className="font-body text-body-sm text-muted">{body}</Text>
      <Text className="font-body-semibold text-label text-accent-text">See Self Pro</Text>
    </Card>
  );
}
