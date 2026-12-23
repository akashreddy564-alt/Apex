import { HStack, Image, Rectangle, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import {
  aspectRatio,
  background,
  clipped,
  containerBackground,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  monospacedDigit,
  padding,
  resizable,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import type { SwitchbackWidgetProps } from '@/lib/switchbackWidget';

/**
 * The Switchback widget: today's landmark photo, edge to edge, with the
 * puzzle's state on top. Small and medium on the Home Screen, a line of text
 * on the Lock Screen. Runs inside the widget extension: no imports used at
 * runtime, no hooks; lib/switchbackWidget builds the props.
 */
function Switchback(props: SwitchbackWidgetProps, environment: WidgetEnvironment) {
  'widget';
  const cream = '#F4F1EA';
  const soft = '#D9D4C9';
  const flame = '#D9733B';
  const done = '#8FD19E';
  const solved = props.solved === true;
  const headline = solved ? 'Solved in ' + (props.time ?? '') : "Today's puzzle";
  const link = widgetURL('apex://trailwords');

  if (environment.widgetFamily === 'accessoryRectangular') {
    return (
      <VStack alignment="leading" spacing={1} modifiers={[containerBackground('clear', 'widget'), link]}>
        <HStack spacing={4}>
          <Image systemName={solved ? 'checkmark.circle.fill' : 'puzzlepiece.fill'} size={12} />
          <Text modifiers={[font({ size: 13, weight: 'semibold' })]}>Switchback</Text>
        </HStack>
        <Text modifiers={[font({ size: 13, weight: 'medium' }), monospacedDigit()]}>
          {solved ? 'Solved ' + (props.time ?? '') : 'New puzzle'}
        </Text>
        <Text modifiers={[font({ size: 12 }), lineLimit(1)]}>{props.place}</Text>
      </VStack>
    );
  }

  const medium = environment.widgetFamily === 'systemMedium';
  const streak =
    props.streak > 0 ? (
      <HStack spacing={3} modifiers={[padding({ horizontal: 7, vertical: 3 }), background('#00000066')]}>
        <Image systemName="flame.fill" size={11} color={flame} />
        <Text modifiers={[font({ size: 12, weight: 'bold' }), monospacedDigit(), foregroundStyle(cream)]}>
          {String(props.streak)}
        </Text>
      </HStack>
    ) : null;

  const text = (
    <VStack alignment="leading" spacing={3} modifiers={[padding({ all: 14 })]}>
      <HStack>
        <Text modifiers={[font({ size: 11, weight: 'heavy' }), foregroundStyle(cream)]}>
          {'SWITCHBACK #' + String(props.number)}
        </Text>
        <Spacer />
        {medium ? null : streak}
      </HStack>
      <Spacer />
      <HStack spacing={5}>
        {solved ? <Image systemName="checkmark.circle.fill" size={14} color={done} /> : null}
        <Text
          modifiers={[font({ size: medium ? 19 : 16, weight: 'bold' }), monospacedDigit(), foregroundStyle(cream), lineLimit(1)]}
        >
          {headline}
        </Text>
      </HStack>
      <Text modifiers={[font({ size: 12, weight: 'medium' }), foregroundStyle(soft), lineLimit(1)]}>{props.place}</Text>
    </VStack>
  );

  const side = medium ? (
    <VStack alignment="trailing" spacing={6} modifiers={[padding({ all: 14 })]}>
      {streak}
      <Spacer />
      <Text modifiers={[font({ size: 13, weight: 'semibold' }), foregroundStyle(cream)]}>
        {solved ? 'Back tomorrow' : 'Find ' + String(props.words) + ' trail words'}
      </Text>
      <Text modifiers={[font({ size: 12, weight: 'medium' }), foregroundStyle(soft)]}>
        {solved ? 'New landmark at midnight' : 'Tap to play'}
      </Text>
    </VStack>
  ) : null;

  return (
    <ZStack modifiers={[containerBackground('#09090B', 'widget'), link]}>
      {props.photo ? (
        <Image
          uiImage={props.photo}
          modifiers={[resizable(), aspectRatio({ contentMode: 'fill' }), frame({ maxWidth: 10000, maxHeight: 10000 }), clipped()]}
        />
      ) : (
        <Rectangle
          modifiers={[
            background({
              type: 'linearGradient',
              colors: ['#2B3A33', '#09090B'],
              startPoint: { x: 0.5, y: 0 },
              endPoint: { x: 0.5, y: 1 },
            }),
          ]}
        />
      )}
      <Rectangle
        modifiers={[
          foregroundStyle({
            type: 'linearGradient',
            colors: ['#00000059', '#00000000', '#000000B3'],
            startPoint: { x: 0.5, y: 0 },
            endPoint: { x: 0.5, y: 1 },
          }),
        ]}
      />
      <HStack modifiers={[frame({ maxWidth: 10000, maxHeight: 10000 })]}>
        {text}
        <Spacer />
        {side}
      </HStack>
    </ZStack>
  );
}

export default createWidget('Switchback', Switchback);
