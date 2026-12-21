import { useConvexAuth } from '@convex-dev/auth/react';
import { router } from 'expo-router';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { type NativeScrollEvent, type NativeSyntheticEvent, ScrollView, type ScrollViewInstance, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TryDemo } from '@/features/account/components/TryDemo';
import { IdentitiesArt, MeaningArt, StepsArt, SystemsArt, VotesArt } from '@/features/account/components/MethodArt';
import { Button, HeaderAction, Row } from '@/shared/components/ui';
import { cx } from '@/shared/lib/cx';
import { space } from '@/shared/theme';

const PAGES: { title: string; body: string; art: () => ReactNode }[] = [
  {
    title: 'Start with who, not what.',
    body: 'Goals end the day you reach them. Identities last. Self begins with the people you want to become: a runner, a present parent, a writer.',
    art: () => <IdentitiesArt />,
  },
  {
    title: 'Decide what it means to you.',
    body: 'For each identity, choose a few things you can count, like miles, phone-free evenings or words written. Your alignment shows how the last four weeks line up. It’s a mirror, not a grade.',
    art: () => <MeaningArt />,
  },
  {
    title: 'Every action is a vote.',
    body: 'Each run and each page is a vote for who you’re becoming. You don’t need a perfect record, just the majority. Quiet days aren’t failures, and paused days don’t count against you.',
    art: () => <VotesArt />,
  },
  {
    title: 'Lean on systems, not willpower.',
    body: 'Tie what you do to a cue and a time you choose. Plans belong to their day and expire with it, so nothing piles up into guilt.',
    art: () => <SystemsArt />,
  },
  {
    title: 'Step forward, day by day.',
    body: 'Each morning, decide what would be a step forward. Each evening, rate how far you got, from a rest day to a leap. Your steps only ever add up.',
    art: () => <StepsArt />,
  },
];

/** The method behind Self, in five pages. Before sign-up it leads to an account; from Settings it's a reread. */
export default function MethodScreen() {
  const { isAuthenticated } = useConvexAuth();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const scroller = useRef<ScrollViewInstance>(null);
  const [page, setPage] = useState(0);
  const last = page === PAGES.length - 1;

  // iOS doesn't fire onMomentumScrollEnd for programmatic scrolls, so buttons set the page themselves.
  // Folding or unfolding (iPhone Duo) or resizing changes the page width: stay on the same page.
  useEffect(() => {
    scroller.current?.scrollTo({ x: page * width, animated: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width]);

  const goTo = (i: number) => {
    setPage(i);
    scroller.current?.scrollTo({ x: i * width, animated: true });
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => setPage(Math.round(e.nativeEvent.contentOffset.x / width));
  const signUp = () => router.push({ pathname: '/sign-in', params: { flow: 'signUp' } });
  const signIn = () => router.push({ pathname: '/sign-in', params: { flow: 'signIn' } });

  return (
    <View className="flex-1 bg-bg" style={{ paddingTop: isAuthenticated ? space.md : insets.top, paddingBottom: insets.bottom + space.lg }}>
      <Row className="h-header justify-between px-3">
        <Text className="px-2 font-body-semibold text-label text-muted">The method · {page + 1} of {PAGES.length}</Text>
        {isAuthenticated ? (
          <HeaderAction label="Close" onPress={() => router.back()} />
        ) : !last ? (
          <HeaderAction label="Skip" onPress={() => goTo(PAGES.length - 1)} />
        ) : null}
      </Row>

      <ScrollView
        ref={scroller}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onScroll}
        className="flex-1">
        {PAGES.map((pg, i) => (
          <View key={pg.title} style={{ width }} className="justify-center gap-8 px-gutter" accessibilityElementsHidden={i !== page} importantForAccessibility={i === page ? 'auto' : 'no-hide-descendants'}>
            <View accessible accessibilityLabel={`Illustration: ${pg.title}`} accessibilityRole="image">
              {pg.art()}
            </View>
            <View className="gap-3">
              <Text className="font-heading text-display-lg text-ink" accessibilityRole="header">
                {pg.title}
              </Text>
              <Text className="font-body text-body-lg text-muted">{pg.body}</Text>
            </View>
          </View>
        ))}
      </ScrollView>

      <View className="gap-4 px-gutter pt-4">
        <Row className="justify-center gap-2" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {PAGES.map((pg, i) => (
            <View key={pg.title} className={cx('h-2 rounded-pill', i === page ? 'w-6 bg-ink' : 'w-2 bg-chip')} />
          ))}
        </Row>
        {!last ? (
          <Button label="Next" onPress={() => goTo(page + 1)} />
        ) : isAuthenticated ? (
          <Button label="Done" onPress={() => router.back()} />
        ) : (
          <>
            <Button label="Create your account" onPress={signUp} />
            <Button kind="ghost" label="I already have an account" onPress={signIn} />
            <TryDemo />
          </>
        )}
      </View>
    </View>
  );
}
