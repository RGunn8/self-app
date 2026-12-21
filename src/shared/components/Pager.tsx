import { type ReactNode, useEffect, useRef, useState } from 'react';
import { type NativeScrollEvent, type NativeSyntheticEvent, Pressable, ScrollView, type ScrollViewInstance, Text, View } from 'react-native';

import { cx } from '@/shared/lib/cx';
import { space } from '@/shared/theme';

export interface PagerPage {
  key: string;
  label: string;
  children: ReactNode;
}

/** Horizontal pages you swipe between. Each page scrolls on its own if its content is tall. */
export function Pager({ pages, bottomInset = 0 }: { pages: PagerPage[]; bottomInset?: number }) {
  const scroller = useRef<ScrollViewInstance>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [page, setPage] = useState(0);
  const last = Math.max(0, pages.length - 1);
  const current = Math.min(page, last);
  const { width, height } = size;

  // Folding or resizing changes the page width: stay on the same page.
  useEffect(() => {
    if (!width) return;
    scroller.current?.scrollTo({ x: current * width, animated: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width, pages.length]);

  const goTo = (i: number) => {
    const next = Math.max(0, Math.min(last, i));
    setPage(next);
    if (width) scroller.current?.scrollTo({ x: next * width, animated: true });
  };

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!width) return;
    setPage(Math.round(e.nativeEvent.contentOffset.x / width));
  };

  if (pages.length === 0) return null;

  return (
    <View className="flex-1">
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0 }}
        contentContainerClassName="gap-2 px-gutter pb-2"
        accessibilityRole="tablist">
        {pages.map((pg, i) => {
          const on = i === current;
          return (
            <Pressable
              key={pg.key}
              onPress={() => goTo(i)}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              className={cx('rounded-pill px-[14px] py-[9px]', on ? 'bg-selected' : 'bg-chip')}>
              <Text className={cx('font-body-semibold text-label', on ? 'text-on-selected' : 'text-ink')}>{pg.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <View
        className="flex-1"
        onLayout={(e) => setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}>
        {width > 0 && height > 0 ? (
          <ScrollView
            ref={scroller}
            horizontal
            pagingEnabled
            nestedScrollEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={onScroll}
            className="flex-1">
            {pages.map((pg, i) => (
              <View
                key={pg.key}
                style={{ width, height }}
                accessibilityElementsHidden={i !== current}
                importantForAccessibility={i === current ? 'auto' : 'no-hide-descendants'}>
                <ScrollView
                  nestedScrollEnabled
                  keyboardShouldPersistTaps="handled"
                  contentContainerClassName="gap-section px-gutter pt-1"
                  contentContainerStyle={{ paddingBottom: bottomInset + space.xxl }}>
                  {pg.children}
                </ScrollView>
              </View>
            ))}
          </ScrollView>
        ) : null}
      </View>
      <View className="flex-row justify-center gap-2 py-2" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {pages.map((pg, i) => (
          <View key={pg.key} className={cx('h-2 rounded-pill', i === current ? 'w-6 bg-ink' : 'w-2 bg-chip')} />
        ))}
      </View>
    </View>
  );
}
