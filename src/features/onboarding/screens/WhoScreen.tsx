import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { OnboardingProgress } from '@/features/onboarding/components/OnboardingProgress';
import { requestIdentities, setWhoText, useWho } from '@/features/onboarding/whoStore';
import { Button, Chip, Input, KEYBOARD_OFFSET, KeyboardBar, Row } from '@/shared/components/ui';
import { useData } from '@/shared/store/data';
import { space } from '@/shared/theme';

const EXAMPLES = ['A runner', 'A present parent', 'Someone who writes', 'Better with money', 'Calmer', 'A musician'];
const MAX_TEXT = 600; // matches convex/onboarding.ts

/** Who do you want to become? In their own words; suggestions are built from this. */
export default function WhoScreen() {
  const insets = useSafeAreaInsets();
  const text = useWho((s) => s.text);
  const userName = useData((s) => s.settings.userName);

  // Examples add to what's written, so people can combine them with their own words.
  const add = (example: string) => setWhoText(text.trim() ? `${text.trim().replace(/[.,]$/, '')}, ${example.toLowerCase()}` : example);

  const next = () => {
    // Start asking now; the suggestions screen shows them as they arrive.
    requestIdentities(userName);
    router.push('/onboarding/suggestions');
  };

  return (
    <View className="flex-1 bg-bg">
      <KeyboardAwareScrollView
        bottomOffset={KEYBOARD_OFFSET}
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="grow px-gutter gap-section"
        contentContainerStyle={{ paddingTop: insets.top + space.xxl, paddingBottom: insets.bottom + space.xl }}>
        <OnboardingProgress step="who" />
        <View className="gap-3">
          <Text className="font-heading text-display-lg text-ink">Who do you want to become?</Text>
          <Text className="font-body text-body-lg text-muted">
            In your own words. A few people you want to be, or what you want more of. Start small: one to three identities is enough. We’ll suggest what to track for each.
          </Text>
        </View>
        <Input
          value={text}
          onChangeText={(t) => setWhoText(t.slice(0, MAX_TEXT))}
          placeholder="I want to run a half marathon, be more present with my kids, and stop overspending"
          multiline
          autoFocus
          className="min-h-[150px]"
          accessibilityLabel="Who you want to become"
        />
        <Row className="flex-wrap">
          {EXAMPLES.map((e) => (
            <Chip key={e} label={`+ ${e}`} onPress={() => add(e)} />
          ))}
        </Row>
        <View className="flex-1" />
        <View className="gap-1">
          <Button label="Suggest my identities" disabled={!text.trim()} onPress={next} />
          <Pressable onPress={() => router.push('/onboarding/checkin')} accessibilityRole="button" className="items-center py-3">
            <Text className="font-body text-body-sm text-muted">Skip, I’ll set these up myself</Text>
          </Pressable>
        </View>
      </KeyboardAwareScrollView>
      <KeyboardBar />
    </View>
  );
}
