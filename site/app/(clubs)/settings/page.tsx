import { Door } from "@/components/account/door";
import { Later, quiet } from "@/components/account/later";
import { Page as Frame } from "@/components/account/shell";
import { Settings } from "@/components/me/settings";

export const metadata = quiet("Your Apex account");

export default function Page() {
  return (
    <Later>
      <Frame narrow title="Account">
        <Door evenOff here="/settings">
          {(me) => <Settings me={me} />}
        </Door>
      </Frame>
    </Later>
  );
}
