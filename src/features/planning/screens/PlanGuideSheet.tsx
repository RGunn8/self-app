import { router } from 'expo-router';
import { Check } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { Button, HeaderAction, ICON_STROKE, Row } from '@/shared/components/ui';
import { cx } from '@/shared/lib/cx';
import { today } from '@/shared/lib/dates';
import { useTheme } from '@/shared/theme';

/** A plan as Home draws it, for the pictures: the circle, the title, when and for whom. */
function SampleRow({ title, sub, color, done }: { title: string; sub: string; color: string; done?: boolean }) {
  const p = useTheme();
  return (
    <Row className="gap-3 rounded-md bg-card px-4 py-3">
      <View className="h-6 w-6 items-center justify-center rounded-full border-2" style={{ borderColor: color, backgroundColor: done ? color : undefined }}>
        {done ? <Check size={14} color={p.onAccent} strokeWidth={ICON_STROKE} /> : null}
      </View>
      <View className="flex-1">
        <Text className={cx('font-body-bold text-[15px]', done ? 'text-muted line-through' : 'text-ink')}>{title}</Text>
        <Text className="font-body text-caption text-muted">{sub}</Text>
      </View>
    </Row>
  );
}

function Pictures({ step }: { step: number }) {
  const p = useTheme();
  const run = p.accents.runner.base;
  const parent = p.accents.parent.base;
  switch (step) {
    case 0:
      return (
        <>
          <SampleRow title="Long run" sub="7:00 AM · Runner" color={run} />
          <SampleRow title="Call mom" sub="Anytime · Present parent" color={parent} />
        </>
      );
    case 1:
      return (
        <>
          <SampleRow title="Long run" sub="7:00 AM · Runner" color={run} done />
          <SampleRow title="Call mom" sub="Anytime · Present parent" color={parent} />
        </>
      );
    case 2:
      return (
        <Row className="items-stretch gap-1">
          <View className="flex-1">
            <SampleRow title="Call mom" sub="Anytime" color={parent} />
          </View>
          {['Tomorrow', 'Not today'].map((label) => (
            <View key={label} className="justify-center rounded-md bg-chip px-3">
              <Text className="font-body-semibold text-label text-ink">{label}</Text>
            </View>
          ))}
        </Row>
      );
    default:
      return (
        <Row className="justify-between rounded-md border-[1.5px] border-dashed border-field-border px-4 py-3">
          <Text className="flex-1 font-body text-body-sm text-muted">1 from yesterday didn’t happen</Text>
          <Text className="font-body-semibold text-[15px] text-accent-text">Bring over</Text>
        </Row>
      );
  }
}

const STEPS = [
  {
    title: 'Decide when',
    body: 'Plan a session of one of your systems, or a one-off intention for an identity. Give it a time if you can: deciding when makes it far more likely to happen.',
  },
  {
    title: 'Tap the circle when it’s done',
    body: 'An intention is ticked off. A system opens its checklist so you can log as you go. Either way, it’s a vote for who you’re becoming.',
  },
  {
    title: 'Swipe to change course',
    body: 'Swipe a plan left to move it to tomorrow, set it aside for today, or remove it. Tap it to change its time or day.',
  },
  {
    title: 'Plans end with the day',
    body: 'Nothing piles up into a to-do list. The next day, anything that didn’t happen is offered to bring over, or let go. Plan week sets up the days ahead.',
  },
];

/** Four quick steps on how plans work, opened from Home. */
export default function PlanGuideSheet() {
  const p = useTheme();
  const [step, setStep] = useState(0);
  const last = step === STEPS.length - 1;
  const { title, body } = STEPS[step];

  return (
    <ScrollView contentContainerClassName="p-gutter pt-6 gap-5 pb-10">
      <Row className="justify-between">
        <Text className="font-body-bold text-overline uppercase text-muted">
          How planning works · {step + 1} of {STEPS.length}
        </Text>
        {!last ? <HeaderAction label="Skip" onPress={() => router.back()} /> : null}
      </Row>
      {/* Fixed height, so the sheet doesn't jump between steps. */}
      <View className="h-[132px] justify-center gap-2">
        <Pictures step={step} />
      </View>
      <View className="min-h-[124px] gap-2">
        <Text className="font-heading text-display-sm text-ink">{title}</Text>
        <Text className="font-body text-body-md text-muted">{body}</Text>
      </View>
      <Row className="justify-center gap-2" accessibilityElementsHidden>
        {STEPS.map((_, i) => (
          <View key={i} className="h-2 rounded-full" style={{ width: i === step ? 18 : 8, backgroundColor: i === step ? p.accent : p.chip }} />
        ))}
      </Row>
      {last ? (
        <View className="gap-2">
          <Button label="Plan today" onPress={() => router.replace({ pathname: '/plan/[day]', params: { day: today() } })} />
          <Button kind="ghost" label="Done" onPress={() => router.back()} />
        </View>
      ) : (
        <Row className="gap-2">
          {step > 0 ? <Button kind="secondary" label="Back" className="flex-1" onPress={() => setStep(step - 1)} /> : null}
          <Button label="Next" className="flex-1" onPress={() => setStep(step + 1)} />
        </Row>
      )}
    </ScrollView>
  );
}
