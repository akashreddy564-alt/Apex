import { Door } from "@/components/account/door";
import { Later, quiet } from "@/components/account/later";
import { Page as Frame } from "@/components/account/shell";
import { HoldInvite, Join } from "@/components/club/join";

export const metadata = quiet("Join a hiking club on Apex");

export default function Page() {
  return (
    <Later>
      <HoldInvite />
      <Frame intro="Your club runs its private page here. The link lets you ask. Someone at the club says yes." narrow title="Join a club">
        <Door here="/clubs/join" why="Sign in, then ask to join">
          {() => <Join />}
        </Door>
      </Frame>
    </Later>
  );
}
