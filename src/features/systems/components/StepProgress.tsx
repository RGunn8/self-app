import { View } from 'react-native';

import { Row } from '@/shared/components/ui';

export function StepProgress({ total, done, color, track }: { total: number; done: number; color: string; track: string }) {
  if (total <= 0) return null;
  return (
    <Row className="gap-1">
      {Array.from({ length: total }, (_, i) => (
        <View key={i} className="h-1.5 flex-1 rounded-pill" style={{ backgroundColor: i < done ? color : track }} />
      ))}
    </Row>
  );
}