import { Later, quiet } from "@/components/account/later";
import { InClub } from "@/components/club/frame";
import { PeoplePage } from "@/components/club/people-page";

type Props = { params: Promise<{ slug: string }> };

export const metadata = quiet("Club members on Apex");

async function Inside({ params }: Props) {
  const { slug } = await params;
  return (
    <InClub here={`/clubs/${slug}/people`} slug={slug}>
      {(club, me) => <PeoplePage club={club} me={me} />}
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
