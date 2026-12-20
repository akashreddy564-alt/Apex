import { requireOptionalNativeModule } from 'expo';
import * as Crypto from 'expo-crypto';
import { Linking, Platform } from 'react-native';

import { batches, callingCodeFor, contactKeys, type ContactEntry } from '@/lib/contactHash';
import { supabase } from '@/lib/supabase';

/**
 * Off until hikers can opt out of being found by email or phone: 057 took
 * match_contacts away on the server, so the row stays hidden. Turn on with
 * the grant in 057's comment; this is JS, so an update can flip it.
 */
const CONTACT_MATCHING_ON = false;

/**
 * Find friends from contacts (055). The contacts module only exists in builds
 * from 1.0.5 on: loading it on an older build throws, so it's loaded only
 * once we know its native side is there, and only when the person taps.
 */
export function contactsAvailable(): boolean {
  return CONTACT_MATCHING_ON && Platform.OS !== 'web' && requireOptionalNativeModule('ExpoContactsNext') !== null;
}

export type FindContactsResult =
  | { kind: 'found'; count: number }
  | { kind: 'denied'; canAskAgain: boolean }
  | { kind: 'empty' }
  | { kind: 'limited' } // the server's daily cap
  | { kind: 'error' };

function deviceLocale(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale ?? null;
  } catch {
    return null;
  }
}

/**
 * Asks for contacts (the system prompt shows only now), reads emails and
 * phone numbers, hashes each on this phone and sends only the hashes.
 * Names and the raw values never leave the phone.
 */
export async function findFriendsFromContacts(): Promise<FindContactsResult> {
  if (!contactsAvailable() || !supabase) return { kind: 'error' };
  const Contacts = await import('expo-contacts');

  const permission = await Contacts.requestPermissionsAsync();
  if (!permission.granted) return { kind: 'denied', canAskAgain: permission.canAskAgain };

  // With iOS 18's limited access this is only the contacts they picked.
  const all = (await Contacts.Contact.getAllDetails([
    Contacts.ContactField.EMAILS,
    Contacts.ContactField.PHONES,
  ])) as ContactEntry[];
  const keys = contactKeys(all, callingCodeFor(deviceLocale()));
  if (keys.length === 0) return { kind: 'empty' };

  const hashes = await Promise.all(
    keys.map(async (k) => (await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, k)).toLowerCase()),
  );

  let count = 0;
  const groups = batches(hashes);
  for (let i = 0; i < groups.length; i++) {
    const { data, error } = await supabase.rpc('match_contacts', { hashes: groups[i], fresh: i === 0 });
    if (error) return error.code === '54000' ? { kind: 'limited' } : { kind: 'error' };
    count = typeof data === 'number' ? data : count;
  }
  return { kind: 'found', count };
}

/** Removes your matches from the server (055's forget_contacts). */
export async function forgetContacts(): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.rpc('forget_contacts');
  return !error;
}

export function openContactsSettings() {
  void Linking.openSettings().catch(() => undefined);
}
