import * as ImagePicker from 'expo-image-picker';
import { ImagePlus, X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { ContourLoader } from '@/components/motion';

import { useColors } from '@/hooks/useColors';
import { persistHikePhoto, resolvePhotoUri } from '@/lib/hikePhotos';
import { fonts } from '@/theme/tokens';

const LARGE = 132;

/**
 * Photos on a hike: thumbnails plus an add button. Used by past and recorded
 * hikes. `large` is the first thing on the details step: a wide invitation
 * until there's a photo, then a strip you can swipe and take photos out of.
 */
export function HikePhotosField({
  photos,
  onChange,
  large = false,
}: {
  photos: string[];
  onChange: (next: string[]) => void;
  large?: boolean;
}) {
  const c = useColors();
  // Uploads finish later: add to the photos there are by then.
  const latest = useRef(photos);
  latest.current = photos;
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const add = () => {
    void ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, allowsMultipleSelection: large, selectionLimit: large ? 6 : 1 }).then(async (result) => {
      if (result.canceled) return;
      const assets = result.assets.filter((asset) => asset?.uri);
      if (assets.length === 0) return;
      setAdding(true);
      setError(null);
      try {
        for (const asset of assets) {
          const stored = await persistHikePhoto({ uri: asset.uri, width: asset.width, height: asset.height });
          latest.current = [...latest.current, stored];
          onChange(latest.current);
        }
      } catch {
        setError('Could not add that photo.');
      } finally {
        setAdding(false);
      }
    });
  };

  const problem = error ? <Text style={{ marginTop: 8, fontSize: 13, color: c.fgMuted, fontFamily: fonts.ui }}>{error}</Text> : null;

  if (large && photos.length === 0) {
    return (
      <View>
        <Pressable accessibilityRole="button" accessibilityLabel="Add photos" onPress={add} disabled={adding}>
          <View
            style={{
              height: LARGE,
              borderRadius: 20,
              borderWidth: 1.5,
              borderStyle: 'dashed',
              borderColor: c.borderStrong,
              backgroundColor: c.surface,
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
            }}
          >
            {adding ? <ContourLoader size="sm" color={c.fgMuted} /> : <ImagePlus size={26} strokeWidth={1.6} color={c.accent} />}
            <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 16 }}>{adding ? 'Adding your photo' : 'Add photos'}</Text>
            <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13 }}>Used when you rank and share</Text>
          </View>
        </Pressable>
        {problem}
      </View>
    );
  }

  if (large) {
    return (
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ gap: 10, paddingHorizontal: 20 }}>
          {photos.map((stored) => (
            <View key={stored}>
              <HikePhoto stored={stored} size={LARGE} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Remove photo"
                onPress={() => onChange(photos.filter((other) => other !== stored))}
                hitSlop={8}
                style={{ position: 'absolute', top: 8, right: 8 }}
              >
                <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(12,14,13,0.72)', alignItems: 'center', justifyContent: 'center' }}>
                  <X size={15} strokeWidth={2.4} color="#F4F1EA" />
                </View>
              </Pressable>
            </View>
          ))}
          <Pressable accessibilityRole="button" accessibilityLabel="Add photo" onPress={add} disabled={adding}>
            <View
              style={{ width: 92, height: LARGE, borderRadius: 18, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.borderStrong, alignItems: 'center', justifyContent: 'center' }}
            >
              {adding ? <ContourLoader size="sm" color={c.fgMuted} /> : <ImagePlus size={22} strokeWidth={1.6} color={c.fgMuted} />}
            </View>
          </Pressable>
        </ScrollView>
        {problem}
      </View>
    );
  }

  return (
    <View>
      <Text style={{ fontSize: 13, color: c.fgMuted, fontFamily: fonts.ui }}>Photos</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
        {photos.map((uri) => (
          <HikePhoto key={uri} stored={uri} />
        ))}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add photo"
          onPress={add}
          disabled={adding}
          style={{
            width: 56,
            height: 56,
            borderRadius: 12,
            borderWidth: 1,
            borderStyle: 'dashed',
            borderColor: c.borderStrong,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {adding ? <ContourLoader size="sm" color={c.fgMuted} /> : <Text style={{ fontSize: 22, color: c.fgMuted }}>+</Text>}
        </Pressable>
      </View>
      {problem}
    </View>
  );
}

function HikePhoto({ stored, size = 56 }: { stored: string; size?: number }) {
  const c = useColors();
  const [uri, setUri] = useState(stored.startsWith('sb:') ? '' : stored);

  useEffect(() => {
    if (!stored.startsWith('sb:')) {
      setUri(stored);
      return;
    }
    let cancelled = false;
    void resolvePhotoUri(stored).then((next) => {
      if (!cancelled) setUri(next);
    });
    return () => {
      cancelled = true;
    };
  }, [stored]);

  return (
    <Image
      source={uri ? { uri } : undefined}
      accessibilityLabel="Hike photo"
      style={{ width: size, height: size, borderRadius: size > 56 ? 18 : 12, backgroundColor: c.raised }}
    />
  );
}
