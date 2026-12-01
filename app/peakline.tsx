import { View } from 'react-native';

import { PeakPlay } from '@/components/peakline/PeakPlay';
import { useColors } from '@/hooks/useColors';
import { usePeakLine } from '@/hooks/usePeakLine';

export default function PeakLineScreen() {
  const c = useColors();
  const game = usePeakLine();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <PeakPlay game={game} />
    </View>
  );
}
