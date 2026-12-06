import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { isFlyoverStyleId, isInviteToken, type FlyoverStyleId, type PendingInviter } from '@/lib/invites';

interface InviteState {
  /** An invite link opened before you had an account: prefills "Who invited you?". */
  pendingInviter: PendingInviter | null;
  /** Your flyover map pick. Only used while the server says it's unlocked (`effectiveStyle`). */
  flyoverStyle: FlyoverStyleId;
  rememberInviter: (id: string, token: string | null) => void;
  clearInviter: () => void;
  setFlyoverStyle: (style: FlyoverStyleId) => void;
}

function parsePending(raw: unknown): PendingInviter | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  return typeof r.id === 'string' && typeof r.at === 'number'
    ? { id: r.id, token: isInviteToken(r.token) ? r.token : null, at: r.at }
    : null;
}

/** On this phone only. The invite itself, and every count, live on the server (migration 039). */
export const useInvites = create<InviteState>()(
  persist(
    (set) => ({
      pendingInviter: null,
      flyoverStyle: 'satellite',
      rememberInviter: (id, token) => set({ pendingInviter: { id, token, at: Date.now() } }),
      clearInviter: () => set({ pendingInviter: null }),
      setFlyoverStyle: (flyoverStyle) => set({ flyoverStyle }),
    }),
    {
      name: 'apex-invites',
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ pendingInviter: s.pendingInviter, flyoverStyle: s.flyoverStyle }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Record<string, unknown>;
        return {
          ...current,
          pendingInviter: parsePending(p.pendingInviter),
          flyoverStyle: isFlyoverStyleId(p.flyoverStyle) ? p.flyoverStyle : 'satellite',
        };
      },
    },
  ),
);
