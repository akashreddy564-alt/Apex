import { Door } from "@/components/account/door";
import { Later, quiet } from "@/components/account/later";
import { Page as Frame } from "@/components/account/shell";
import { Rankings } from "@/components/me/rankings";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };
export const metadata = quiet("Rankings on Apex");

async function Inside({ searchParams }: Props) {
  const asked = await searchParams;
  return (
    <Frame title="Rankings">
      <Door here="/rankings">{() => <Rankings asked={asked} />}</Door>
    </Frame>
  );
}

export default function Page(props: Props) {
  return (
    <Later>
      <Inside {...props} />
    </Later>
  );
}
