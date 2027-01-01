import { Later, quiet } from "@/components/account/later";
import { InClub } from "@/components/club/frame";
import { OutingsPage } from "@/components/club/outing-pages";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export const metadata = quiet("Club outings on Apex");

async function Inside({ params, searchParams }: Props) {
  const { slug } = await params;
  const asked = await searchParams;
  return (
    <InClub here={`/clubs/${slug}/outings`} slug={slug}>
      {(club) => <OutingsPage asked={asked} club={club} />}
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
