import { Later, quiet } from "@/components/account/later";
import { InClub } from "@/components/club/frame";
import { FindPage } from "@/components/club/find-page";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export const metadata = quiet("Find a hike on Apex");

async function Inside({ params, searchParams }: Props) {
  const { slug } = await params;
  const asked = await searchParams;
  return (
    <InClub here={`/clubs/${slug}/find`} slug={slug}>
      {(club) => <FindPage asked={asked} club={club} />}
    </InClub>
  );
}

export default function Page(props: Props) {
  return (
    <Later>
      <Inside {...props} />
    </Later>
  );
}
