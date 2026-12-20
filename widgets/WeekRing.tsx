import { Divider, Gauge, HStack, Image, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  containerBackground,
  font,
  foregroundStyle,
  frame,
  gaugeStyle,
  lineLimit,
  monospacedDigit,
  padding,
  resizable,
  scaleEffect,
  tint,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import type { WeekWidgetProps } from '@/lib/weekWidget';

/**
 * The Week ring widget: this week's progress toward the goal, the goat's
 * mood about it, and the days left. The medium size adds a friend's latest
 * hike. A ring on the Lock Screen. Runs inside the widget extension: no
 * imports used at runtime, no hooks, everything arrives through props
 * (lib/weekWidget builds them).
 */
function WeekRing(props: WeekWidgetProps, environment: WidgetEnvironment) {
  'widget';
  const dark = environment.colorScheme === 'dark';
  const fg = dark ? '#F4F1EA' : '#151816';
  const muted = dark ? '#A3A69E' : '#5E625C';
  const bg = dark ? '#09090B' : '#F4F1EA';
  const ring = props.fraction >= 1 ? '#5F9B6E' : props.metric === 'distance' ? '#6FA9D8' : '#C08552';
  const nudge = '#D9733B';
  const done = props.done ?? '0';
  const fraction = props.fraction ?? 0;
  // A timeline saved before the goat existed has no line; keep the old caption.
  const line =
    props.line ??
    'of ' +
      props.target +
      ' ' +
      props.unit +
      (props.hikes === 1 ? ' · 1 hike' : props.hikes > 1 ? ' · ' + String(props.hikes) + ' hikes' : '');
  const lineColor = props.mood === 'nudge' ? nudge : muted;

  if (environment.widgetFamily === 'accessoryCircular') {
    return (
      <Gauge
        value={fraction}
        min={0}
        max={1}
        currentValueLabel={<Text modifiers={[font({ size: 13, weight: 'semibold' }), monospacedDigit()]}>{done}</Text>}
        // Lock Screen widgets still need a container background on iOS 17+, or iOS shows a placeholder.
        modifiers={[gaugeStyle('circularCapacity'), containerBackground('clear', 'widget'), widgetURL('apex://goal')]}
      >
        <Text>{props.unit}</Text>
      </Gauge>
    );
  }

  const gauge = (
    <Gauge
      value={fraction}
      min={0}
      max={1}
      currentValueLabel={
        <Text modifiers={[font({ size: 15, weight: 'bold' }), monospacedDigit(), foregroundStyle(fg)]}>{done}</Text>
      }
      modifiers={[gaugeStyle('circularCapacity'), tint(ring), scaleEffect(1.45), frame({ width: 84, height: 84 })]}
    >
      <Text>{props.unit}</Text>
    </Gauge>
  );
  const streak =
    props.streak > 0 ? (
      <HStack spacing={2}>
        <Image systemName="flame.fill" size={11} color="#D9733B" />
        <Text modifiers={[font({ size: 11, weight: 'semibold' }), monospacedDigit(), foregroundStyle(fg)]}>
          {String(props.streak)}
        </Text>
      </HStack>
    ) : null;
  const goat = props.goat ? (
    <Image uiImage={props.goat} modifiers={[resizable(), frame({ width: 44, height: 44 })]} />
  ) : null;

  if (environment.widgetFamily === 'systemMedium') {
    return (
      <HStack spacing={16} modifiers={[padding({ all: 14 }), containerBackground(bg, 'widget'), widgetURL('apex://goal')]}>
        <VStack alignment="leading" spacing={6}>
          <Text modifiers={[font({ size: 11, weight: 'semibold' }), foregroundStyle(muted)]}>THIS WEEK</Text>
          <Spacer />
          {gauge}
          <Spacer />
        </VStack>
        <VStack alignment="leading" spacing={6}>
          <HStack spacing={8}>
            {goat}
            <VStack alignment="leading" spacing={2}>
              <Text
                modifiers={[
                  font({ size: 15, weight: 'bold' }),
                  monospacedDigit(),
                  foregroundStyle(props.mood === 'nudge' ? nudge : fg),
                  lineLimit(2),
                ]}
              >
                {line}
              </Text>
              {streak}
            </VStack>
          </HStack>
          <Spacer />
          {props.friend ? (
            <VStack alignment="leading" spacing={6}>
              <Divider />
              <HStack spacing={5}>
                <Image systemName="figure.hiking" size={12} color={muted} />
                <Text modifiers={[font({ size: 12, weight: 'medium' }), foregroundStyle(muted), lineLimit(1)]}>
                  {props.friend}
                </Text>
              </HStack>
            </VStack>
          ) : null}
        </VStack>
        <Spacer />
      </HStack>
    );
  }

  return (
    <VStack
      alignment="leading"
      spacing={6}
      modifiers={[padding({ all: 14 }), containerBackground(bg, 'widget'), widgetURL('apex://goal')]}
    >
      <HStack spacing={4}>
        <Text modifiers={[font({ size: 11, weight: 'semibold' }), foregroundStyle(muted)]}>THIS WEEK</Text>
        <Spacer />
        {streak}
      </HStack>
      <Spacer />
      <HStack>
        {goat}
        <Spacer />
        {gauge}
        <Spacer />
      </HStack>
      <Spacer />
      <Text
        modifiers={[font({ size: 12, weight: 'semibold' }), monospacedDigit(), foregroundStyle(lineColor), lineLimit(1)]}
      >
        {line}
      </Text>
    </VStack>
  );
}

export default createWidget('WeekRing', WeekRing);
