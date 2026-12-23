import { Share } from 'react-native';

import { inviteUrl } from '@/lib/invites';
import type { Profile } from '@/lib/profile';

/** The share sheet with your invite link: whoever joins through it follows you straight away (039). */
export function shareInvite(profile: Pick<Profile, 'id' | 'username'>, token: string | null) {
  void Share.share({
    message: `Hike with me on Apex. I’m @${profile.username}. ${inviteUrl(profile.id, token)}`,
  });
}
