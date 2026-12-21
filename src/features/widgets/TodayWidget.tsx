// The Today home-screen widget. The 'widget' function is compiled to a string and run inside the
// widget extension: only @expo/ui SwiftUI components, no hooks, no app code, nothing from module
// scope. Everything it shows comes in as props from summary.ts.
import { Circle, Gauge, HStack, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  containerBackground,
  font,
  foregroundStyle,
  frame,
  gaugeStyle,
  strikethrough,
  tint,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import { signedOutProps, type TodayWidgetProps } from '@/features/widgets/summary';

const TodayWidget = (props: TodayWidgetProps, environment: WidgetEnvironment) => {
  'widget';
  const dark = environment.colorScheme === 'dark';
  const c = (tone: { light: string; dark: string }) => (dark ? tone.dark : tone.light);
  const ink = c(props.colors.ink);
  const muted = c(props.colors.muted);
  const accent = c(props.colors.accent);
  const root = [widgetURL('identity:///'), containerBackground(c(props.colors.bg), 'widget')];

  const ring = (size: number) => (
    <Gauge value={props.ring ?? 0} modifiers={[gaugeStyle('circularCapacity'), tint(accent), frame({ width: size, height: size })]} />
  );

  if (environment.widgetFamily === 'accessoryCircular') {
    // Lock screen: the system tints it, so only the shape matters.
    return <Gauge value={props.ring ?? 0} modifiers={[gaugeStyle('circularCapacity'), ...root]} />;
  }

  const summary = (
    <VStack alignment="leading" spacing={4}>
      <Text modifiers={[font({ size: 13, weight: 'semibold' }), foregroundStyle(accent)]}>{props.label}</Text>
      {props.signedIn && props.ring !== undefined ? ring(44) : null}
      <Spacer />
      <Text modifiers={[font({ size: 17, weight: 'bold', design: 'rounded' }), foregroundStyle(ink)]}>{props.headline}</Text>
    </VStack>
  );

  const list = (
    <VStack alignment="leading" spacing={7}>
      {props.items.map((item, i) => (
        <HStack key={i} spacing={7}>
          <Circle modifiers={[foregroundStyle(c(item.color)), frame({ width: 7, height: 7 })]} />
          <Text
            modifiers={[
              font({ size: 14, weight: item.done ? 'regular' : 'medium' }),
              foregroundStyle(item.done ? muted : ink),
              strikethrough({ isActive: item.done, pattern: 'solid' }),
            ]}>
            {item.title}
          </Text>
          <Spacer />
          {item.time ? <Text modifiers={[font({ size: 12 }), foregroundStyle(muted)]}>{item.time}</Text> : null}
        </HStack>
      ))}
      {props.more > 0 ? <Text modifiers={[font({ size: 12 }), foregroundStyle(muted)]}>{'+' + props.more + ' more'}</Text> : null}
    </VStack>
  );

  if (environment.widgetFamily === 'systemMedium' && props.items.length > 0) {
    return (
      <HStack alignment="top" spacing={16} modifiers={root}>
        {summary}
        {list}
      </HStack>
    );
  }

  return (
    <VStack alignment="leading" modifiers={root}>
      {summary}
    </VStack>
  );
};

export default createWidget('TodayWidget', TodayWidget, signedOutProps);
