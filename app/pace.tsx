import { View } from 'react-native';

import { PacePlay } from '@/components/pace/PacePlay';
import { useColors } from '@/hooks/useColors';
import { usePace } from '@/hooks/usePace';

export default function PaceScreen() {
  const c = useColors();
  const game = usePace();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <PacePlay game={game} />
    </View>
  );
}
