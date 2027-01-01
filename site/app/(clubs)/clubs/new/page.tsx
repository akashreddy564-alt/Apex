import { Door } from "@/components/account/door";
import { Later, quiet } from "@/components/account/later";
import { Page as Frame } from "@/components/account/shell";
import { NewClub } from "@/components/club/clubs-bits";

export const metadata = quiet("Start a club on Apex");

export default function Page() {
  return (
    <Later>
      <Frame intro="A private place for the routes you do and how they went. Your club’s own signup, waiver and calendar stay where they are." narrow title="Start a club">
        <Door here="/clubs/new" why="Sign in to start a club">
          {() => <NewClub />}
        </Door>
      </Frame>
    </Later>
  );
}
