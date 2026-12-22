import { contrastRatio } from '@/lib/contrast';

/** The compiled widget is source text that runs in the extension; run it here with stand-ins. */
let mockSource: string;
jest.mock('@expo/ui/swift-ui', () => ({}));
jest.mock('@expo/ui/swift-ui/modifiers', () => ({}));
jest.mock('expo-widgets', () => ({
  createLiveActivity: (_name: string, layout: string) => {
    mockSource = layout;
    return {};
  },
}));

// eslint-disable-next-line import/first
import '@/widgets/HikeActivity';

function mockLayout(props: object, env: object): Record<string, unknown> {
  const views = ['HStack', 'Image', 'ProgressView', 'Spacer', 'Text', 'VStack'];
  const modifiers = ['activityBackgroundTint', 'font', 'foregroundStyle', 'monospacedDigit', 'padding', 'progressViewStyle', 'tint'];
  const jsx = (type: string, p: object) => ({ type, props: p });
  const names = [...views, ...modifiers, '_jsx', '_jsxs'];
  const values = [...views, ...modifiers.map((name) => (value: unknown) => ({ name, value })), jsx, jsx];
  return new Function(...names, `return (${mockSource});`)(...values)(props, env);
}

type Node = { type?: unknown; props?: { children?: unknown; modifiers?: { name: string; value: unknown }[] } };
function inks(node: unknown, out: string[] = []): string[] {
  if (Array.isArray(node)) node.forEach((n) => inks(n, out));
  else if (node && typeof node === 'object') {
    const { type, props } = node as Node;
    if (type === 'Text') out.push(String(props?.modifiers?.find((m) => m.name === 'foregroundStyle')?.value));
    inks(props?.children, out);
  }
  return out;
}

/** Every word on the tracking widget must read on black, in Light and in Dark. */
it.each(['light', 'dark'])('is readable on black with the phone in %s mode', (colorScheme) => {
  for (const paused of [false, true]) {
    const slots = mockLayout(
      { trail: 'Dick Creek', miles: '0.27', climbFt: '12', clockFrom: 0, paused, clockText: '0:06:10', progress: 0.4, ofMiles: '1.0', climbLeftFt: '40', sunsetAt: 1 },
      { colorScheme },
    );
    const colors = Object.values(slots).flatMap((slot) => inks(slot));
    expect(colors.length).toBeGreaterThan(8);
    for (const ink of colors) expect(contrastRatio(ink, '#121513')).toBeGreaterThanOrEqual(4.5);
  }
});
