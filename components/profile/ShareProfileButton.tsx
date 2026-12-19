import { Share as ShareIcon } from 'lucide-react-native';
import { Share } from 'react-native';

import { PressScale } from '@/components/motion';
import { SymbolIcon } from '@/components/SymbolIcon';
import { useColors } from '@/hooks/useColors';
import { useInviteToken } from '@/hooks/useInviteProgress';
import { inviteUrl } from '@/lib/invites';

/**
 * The round share button in a profile's top corner. Your own profile shares
 * your invite link (whoever joins through it follows you straight away);
 * someone else's shares the page that opens their profile in Apex.
 */
export function ShareProfileButton({
  personId,
  username,
  name,
  self,
  inHeader = false,
}: {
  personId: string;
  username: string;
  name: string;
  self: boolean;
  /** In a native header: iOS draws the glass circle, so no circle of our own (two read as overlapping). */
  inHeader?: boolean;
}) {
  const c = useColors();
  const token = useInviteToken();
  const share = () => {
    const url = inviteUrl(personId, self ? token : null);
    const message = self
      ? `Hike with me on Apex. I’m @${username}. ${url}`
      : `${name} (@${username}) ranks their hikes on Apex. ${url}`;
    void Share.share({ message }).catch(() => undefined);
  };
  return (
    <PressScale
      to={0.9}
      accessibilityRole="button"
      accessibilityLabel={self ? 'Share your profile' : `Share ${name}’s profile`}
      onPress={share}
      hitSlop={8}
      style={
        inHeader
          ? { alignItems: 'center', justifyContent: 'center', width: 36, height: 36 }
          : { alignItems: 'center', justifyContent: 'center', borderRadius: 999, backgroundColor: c.surface, width: 44, height: 44, borderWidth: 1, borderColor: c.raised }
      }
    >
      <SymbolIcon name="square.and.arrow.up" fallback={ShareIcon} size={19} color={c.fg2} />
    </PressScale>
  );
}
