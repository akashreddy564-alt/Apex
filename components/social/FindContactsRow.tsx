import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQueryClient } from '@tanstack/react-query';
import { BookUser } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { useAuth } from '@/hooks/useAuth';
import { useColors } from '@/hooks/useColors';
import { contactsAvailable, findFriendsFromContacts, openContactsSettings } from '@/lib/findContacts';
import { withAlpha } from '@/theme/color';
import { fonts } from '@/theme/tokens';

/** The last lookup on this phone, per account, so the row can say what it found. */
const useLastLookup = create<{ uid: string | null; count: number | null; set: (uid: string, count: number) => void }>()(
  persist((set) => ({ uid: null, count: null, set: (uid, count) => set({ uid, count }) }), {
    name: 'apex-find-contacts',
    version: 1,
    storage: createJSONStorage(() => AsyncStorage),
    partialize: (s) => ({ uid: s.uid, count: s.count }),
  }),
);

type Note = null | 'denied' | 'settings' | 'empty' | 'limited' | 'error';

const NOTES: Record<Exclude<Note, null>, string> = {
  denied: 'Apex can’t see your contacts. Tap again to allow.',
  settings: 'Contacts are off for Apex. Turn them on in Settings.',
  empty: 'No emails or phone numbers in your contacts.',
  limited: 'That’s enough lookups for today. Try again tomorrow.',
  error: 'Couldn’t check your contacts. Try again.',
};

/**
 * "Find friends from your contacts" on People you may know (055). The system
 * prompt appears only after "Find contacts" is tapped. Only hashes leave the
 * phone; matches show up above as "In your contacts". Hidden on web and on
 * builds without the contacts module (before 1.0.5).
 */
export function FindContactsRow() {
  const c = useColors();
  const qc = useQueryClient();
  const { session } = useAuth();
  const uid = session?.user.id ?? null;
  const last = useLastLookup();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note>(null);

  if (!uid || !contactsAvailable()) return null;
  const found = last.uid === uid ? last.count : null;

  const run = async () => {
    if (note === 'settings') {
      openContactsSettings();
      return;
    }
    setBusy(true);
    setNote(null);
    try {
      const r = await findFriendsFromContacts();
      if (r.kind === 'found') {
        last.set(uid, r.count);
        await qc.invalidateQueries({ queryKey: ['peopleYouMayKnow', uid] });
      } else if (r.kind === 'denied') setNote(r.canAskAgain ? 'denied' : 'settings');
      else setNote(r.kind);
    } catch {
      setNote('error');
    } finally {
      setBusy(false);
    }
  };

  const title =
    found === null
      ? 'Find friends from your contacts'
      : found === 0
        ? 'None of your contacts are on Apex yet'
        : `${found} ${found === 1 ? 'contact is' : 'contacts are'} on Apex`;
  const sub = note
    ? NOTES[note]
    : found === null
      ? 'Emails and numbers are scrambled on your phone before they’re checked.'
      : 'Invite the rest with your link.';
  const action = note === 'settings' ? 'Settings' : found === null ? 'Find contacts' : 'Check again';

  return (
    <View
      className="mx-4 mt-3 flex-row items-center"
      style={{ gap: 12, padding: 12, borderRadius: 16, backgroundColor: c.surface, borderWidth: 1, borderColor: c.raised }}
    >
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: 18,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: withAlpha(c.climb, 0.12),
        }}
      >
        <BookUser size={18} strokeWidth={2} color={c.climb} />
      </View>
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 14 }}>
          {title}
        </Text>
        <Text numberOfLines={2} style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 12, lineHeight: 16, marginTop: 2 }}>
          {sub}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={action}
        accessibilityState={{ busy }}
        disabled={busy}
        onPress={() => void run()}
        hitSlop={8}
        className="active:opacity-80"
        style={{
          minWidth: 64,
          height: 32,
          paddingHorizontal: 12,
          borderRadius: 16,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: found === null && !note ? c.accent : withAlpha(c.accent, 0.12),
        }}
      >
        {busy ? (
          <ActivityIndicator size="small" color={found === null && !note ? c.onAccent : c.accent} />
        ) : (
          <Text
            style={{
              color: found === null && !note ? c.onAccent : c.accent,
              fontFamily: fonts.uiSemibold,
              fontSize: 13,
            }}
          >
            {action}
          </Text>
        )}
      </Pressable>
    </View>
  );
}
