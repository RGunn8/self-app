import { router } from 'expo-router';
import { Moon, Settings as Gear } from 'lucide-react-native';
import { Pressable, Text, View } from 'react-native';

import { SmallStepCard } from '@/features/days/components/SmallStepCard';
import { formatSteps, phaseOf, SHUTDOWN, unreviewedYesterday } from '@/features/days/domain';
import { useDayRecord } from '@/features/days/views';
import { GetBackOnCard } from '@/features/systems/components/GetBackOnCard';
import { HeaderAction, ICON_STROKE, Pill, Row } from '@/shared/components/ui';
import { fmt, greeting, today } from '@/shared/lib/dates';
import { useData } from '@/shared/store/data';
import { useTheme } from '@/shared/theme';

const startDay = (day: string) => router.push({ pathname: '/day/[day]/start', params: { day } });
const reviewDay = (day: string) => router.push({ pathname: '/day/[day]/review', params: { day } });

function Prompt({ text, action, onPress }: { text: string; action: string; onPress: () => void }) {
  return (
    <Row className="justify-between rounded-md border-[1.5px] border-dashed border-field-border px-4 py-3">
      <Text className="flex-1 font-body text-body-sm text-muted" numberOfLines={2}>
        {text}
      </Text>
      <HeaderAction label={action} onPress={onPress} />
    </Row>
  );
}

/** Greeting, intention, shutdown prompts, and GetBackOn — shared by MVP and advanced Today. */
export function TodayChrome({ progressLine, showEveningShutdown }: { progressLine?: string | null; showEveningShutdown?: boolean }) {
  const p = useTheme();
  const userName = useData((s) => s.settings.userName);
  const hasIdentities = useData((s) => s.identities.some((i) => i.archivedAt === null));
  const t = today();
  const record = useDayRecord(t);
  const unreviewed = useData((s) => unreviewedYesterday(s.days, t));
  const phase = phaseOf(record, new Date().getHours());

  return (
  <>
      <View className="gap-1">
        <Row className="justify-between">
          <Text numberOfLines={1} className="flex-1 font-body text-body-sm text-muted">
            {greeting()}
            {userName ? `, ${userName}` : ''} · {fmt.dowShort(t)}
          </Text>
          <Row className="gap-1">
            {hasIdentities ? (
              <Pressable onPress={() => reviewDay(t)} accessibilityRole="button" accessibilityLabel={SHUTDOWN.moonHint} className="p-2">
                <Moon size={22} color={p.accentText} strokeWidth={ICON_STROKE} />
              </Pressable>
            ) : null}
            <Pressable onPress={() => router.push('/settings')} accessibilityRole="button" accessibilityLabel="Settings" className="p-2">
              <Gear size={22} color={p.textMuted} strokeWidth={ICON_STROKE} />
            </Pressable>
          </Row>
        </Row>
        <Row className="justify-between">
          <Text className="font-heading text-display-lg text-ink">Today</Text>
        </Row>
        {progressLine ? <Text className="font-body text-body-sm text-muted">{progressLine}</Text> : null}
        {record?.intention ? (
          <Pressable onPress={() => startDay(t)} accessibilityRole="button" accessibilityHint="Edit today’s intention" className="flex-row items-baseline gap-1.5 pt-0.5">
            <Text className="font-body-semibold text-body-sm text-muted">Intention</Text>
            <Text className="flex-1 font-body-semibold text-body-sm text-ink">{record.intention}</Text>
          </Pressable>
        ) : null}
      </View>

      {hasIdentities ? <GetBackOnCard /> : null}

      {hasIdentities && unreviewed ? (
        <Prompt text={`Yesterday: “${unreviewed.intention}”. How far did you get?`} action="Review" onPress={() => reviewDay(unreviewed.day)} />
      ) : null}

      {hasIdentities && phase === 'start' && !record?.intention ? (
        <Prompt text="What would be a step forward today? One sentence is enough." action="Set intention" onPress={() => startDay(t)} />
      ) : null}
      {hasIdentities && phase === 'review' && showEveningShutdown ? (
        <Prompt text={SHUTDOWN.eveningLead} action={SHUTDOWN.startAction} onPress={() => reviewDay(t)} />
      ) : null}
      {hasIdentities && phase === 'done' ? (
        <Pressable onPress={() => reviewDay(t)} accessibilityRole="button" accessibilityHint={SHUTDOWN.editHint} className="flex-row items-center gap-2">
          <Pill label={record!.steps === 0 ? 'Rest day' : `${formatSteps(record!.steps!)} forward`} bg={record!.steps ? p.accent : p.chip} fg={record!.steps ? p.onAccent : p.textMuted} />
          <Text className="flex-1 font-body text-caption text-muted">{SHUTDOWN.doneLine}</Text>
        </Pressable>
      ) : null}

      {hasIdentities ? <SmallStepCard /> : null}
  </>
  );
}

export { reviewDay, startDay };