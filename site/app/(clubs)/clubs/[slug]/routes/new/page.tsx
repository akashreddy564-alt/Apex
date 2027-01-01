import { Later, quiet } from "@/components/account/later";
import { InClub } from "@/components/club/frame";
import { NewRoute } from "@/components/club/route-pages";

type Props = { params: Promise<{ slug: string }> };

export const metadata = quiet("A route on Apex");

async function Inside({ params }: Props) {
  const { slug } = await params;
  return (
    <InClub here={`/clubs/${slug}/routes/new`} slug={slug}>
      {(club) => <NewRoute club={club} />}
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
