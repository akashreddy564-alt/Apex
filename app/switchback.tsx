import { View } from 'react-native';

import { SwitchbackPlay } from '@/components/switchback/SwitchbackPlay';
import { useColors } from '@/hooks/useColors';
import { useSwitchback } from '@/hooks/useSwitchback';

export default function SwitchbackScreen() {
  const c = useColors();
  const game = useSwitchback();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <SwitchbackPlay game={game} />
    </View>
  );
}
