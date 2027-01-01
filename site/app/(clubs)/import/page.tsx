import { Door } from "@/components/account/door";
import { Later, quiet } from "@/components/account/later";
import { Page as Frame } from "@/components/account/shell";
import { ImportFlow } from "@/components/import/flow";
import { atLeast, type MyClubs } from "@/lib/club";
import { read } from "@/lib/server/apex";

export const metadata = quiet("Import your hikes on Apex");

async function Flow() {
  const mine = await read<MyClubs | null>("my_clubs");
  return <ImportFlow leads={(mine?.clubs ?? []).filter((c) => atLeast(c.role, "leader")).map(({ id, slug, name }) => ({ id, slug, name }))} />;
}

export default function Page() {
  return (
    <Later>
      <Frame title="Import your hikes">
        <Door here="/import">{() => <Flow />}</Door>
      </Frame>
    </Later>
  );
}
