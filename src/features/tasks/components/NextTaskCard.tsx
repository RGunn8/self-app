import { Check, Link as LinkIcon } from 'lucide-react-native';
import { Linking, Pressable, Text, View } from 'react-native';

import { HeroButton } from '@/features/planning/components/HomeCards';
import { formatTime } from '@/features/planning/domain';
import { moveTask, openTask, toggleTask } from '@/features/tasks/actions';
import { formatMins } from '@/features/tasks/domain';
import type { Task } from '@/features/tasks/model';
import { Card, ICON_STROKE, Overline, Row } from '@/shared/components/ui';
import { addDays } from '@/shared/lib/dates';
import { useData } from '@/shared/store/data';
import { accentFor, useTheme } from '@/shared/theme';

const withScheme = (url: string) => (/^[a-z][a-z0-9+.-]*:/i.test(url) ? url : `https://${url}`);

/** The one thing to do next, when it's a task: done right here, or pushed to tomorrow. */
export function NextTaskCard({ task, earlier }: { task: Task; earlier: boolean }) {
  const p = useTheme();
  const today = useData((s) => s.day);
  const identities = useData((s) => s.identities);
  const who = task.identityIds.map((id) => identities.find((i) => i.id === id)).filter((i) => i !== undefined);
  const dot = who[0] ? accentFor(p, who[0].accent).base : p.neutral[600];
  const kicker = [earlier ? `From earlier · ${formatTime(task.time!)}` : `Next win · ${task.time ? formatTime(task.time) : 'anytime'}`, task.mins !== null ? formatMins(task.mins) : null]
    .filter(Boolean)
    .join(' · ');
  return (
    <Card className="gap-2.5 p-[18px]">
      <Pressable onPress={() => openTask(task)} accessibilityRole="button" accessibilityHint="Edit this task" className="gap-2.5">
        <Row>
          <View className="h-2 w-2 rounded-full" style={{ backgroundColor: dot }} />
          <Overline color={p.accentText}>{kicker}</Overline>
        </Row>
        <Text className="font-heading text-display-sm text-ink">{task.title}</Text>
        {who.length ? <Text className="font-body text-caption text-muted">{who.map((i) => i.name).join(' · ')}</Text> : null}
      </Pressable>
      <Row className="flex-wrap pt-1">
        <HeroButton label="Done" icon={<Check size={18} color={p.onAccent} strokeWidth={ICON_STROKE} />} onPress={() => toggleTask(task)} />
        {task.link ? (
          <HeroButton outlined label="Open link" icon={<LinkIcon size={16} color={p.text} strokeWidth={ICON_STROKE} />} onPress={() => Linking.openURL(withScheme(task.link!)).catch(() => {})} />
        ) : null}
        <HeroButton outlined label="Tomorrow" onPress={() => moveTask(task, addDays(today, 1))} />
      </Row>
    </Card>
  );
}
