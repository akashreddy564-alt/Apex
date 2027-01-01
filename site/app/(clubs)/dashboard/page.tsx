import { Door } from "@/components/account/door";
import { Later, quiet } from "@/components/account/later";
import { Page as Frame } from "@/components/account/shell";
import { MyHikes } from "@/components/me/my-hikes";

export const metadata = quiet("Your hikes on Apex");

export default function Page() {
  return (
    <Later>
      <Frame title="My hikes">
        <Door here="/dashboard">{() => <MyHikes />}</Door>
      </Frame>
    </Later>
  );
}
