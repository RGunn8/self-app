import { useAuthActions } from '@convex-dev/auth/react';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, Text, type TextInputInstance, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { authMessage } from '@/features/account/actions';
import { TryDemo } from '@/features/account/components/TryDemo';
import { Button, Field, Input, KEYBOARD_OFFSET, KeyboardBar, NavHeader } from '@/shared/components/ui';
import { space } from '@/shared/theme';

const MIN_PASSWORD = 8; // matches convex/auth.ts

type Flow = 'signIn' | 'signUp';

/** One screen for both: a new account by default after the method, or signing back in. */
export default function SignInScreen() {
  const params = useLocalSearchParams<{ flow?: Flow }>();
  const insets = useSafeAreaInsets();
  const { signIn } = useAuthActions();
  const [flow, setFlow] = useState<Flow>(params.flow === 'signIn' ? 'signIn' : 'signUp');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const passwordRef = useRef<TextInputInstance>(null);
  const isSignUp = flow === 'signUp';

  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const passwordOk = isSignUp ? password.length >= MIN_PASSWORD : password.length > 0;

  const submit = async () => {
    if (!emailOk || !passwordOk || busy) return;
    setBusy(true);
    setError(null);
    try {
      // On success the auth state flips and the root layout moves on; nothing to navigate here.
      await signIn('password', { email: email.trim().toLowerCase(), password, flow });
    } catch (e) {
      setError(authMessage(e, flow));
      setBusy(false);
    }
  };

  const switchFlow = () => {
    setFlow(isSignUp ? 'signIn' : 'signUp');
    setError(null);
  };

  return (
    <View className="flex-1 bg-bg" style={{ paddingTop: insets.top }}>
      <NavHeader left={router.canGoBack() ? undefined : <View />} />
      <KeyboardAwareScrollView
        bottomOffset={KEYBOARD_OFFSET}
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="grow px-gutter gap-section"
        contentContainerStyle={{ paddingTop: space.lg, paddingBottom: insets.bottom + space.xl }}>
        <View className="gap-2">
          <Text className="font-heading text-display-lg text-ink">{isSignUp ? 'Make it yours' : 'Welcome back'}</Text>
          <Text className="font-body text-body-lg text-muted">
            {isSignUp
              ? 'An account keeps your identities, history and wins safe, and on every device you sign in to.'
              : 'Sign in to pick up where you left off.'}
          </Text>
        </View>

        <View className="gap-4">
          <Field label="Email">
            <Input
              value={email}
              onChangeText={setEmail}
              placeholder="you@example.com"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              autoComplete="email"
              textContentType="emailAddress"
              returnKeyType="next"
              onSubmitEditing={() => passwordRef.current?.focus()}
              accessibilityLabel="Email"
            />
          </Field>
          <Field label="Password" help={isSignUp ? `At least ${MIN_PASSWORD} characters.` : undefined}>
            <Input
              ref={passwordRef}
              value={password}
              onChangeText={setPassword}
              placeholder={isSignUp ? 'Choose a password' : 'Your password'}
              secureTextEntry
              autoCapitalize="none"
              autoComplete={isSignUp ? 'new-password' : 'current-password'}
              textContentType={isSignUp ? 'newPassword' : 'password'}
              returnKeyType="go"
              onSubmitEditing={submit}
              accessibilityLabel="Password"
            />
          </Field>
          {error ? (
            <Text className="font-body-semibold text-body-sm text-accent-text" accessibilityLiveRegion="polite">
              {error}
            </Text>
          ) : null}
        </View>

        <View className="flex-1" />

        <View className="gap-2">
          <Button label={isSignUp ? 'Create account' : 'Sign in'} disabled={!emailOk || !passwordOk} loading={busy} onPress={submit} />
          <Pressable onPress={switchFlow} accessibilityRole="button" className="items-center py-3">
            <Text className="font-body text-body-sm text-muted">
              {isSignUp ? 'Already have an account? ' : 'New here? '}
              <Text className="font-body-bold text-accent-text">{isSignUp ? 'Sign in' : 'Create one'}</Text>
            </Text>
          </Pressable>
          <TryDemo />
        </View>
      </KeyboardAwareScrollView>
      <KeyboardBar />
    </View>
  );
}
