import { Later, quiet } from "@/components/account/later";
import { InClub, isId, NotHere } from "@/components/club/frame";
import { ShortlistPage } from "@/components/club/compare-page";

type Props = { params: Promise<{ slug: string; id: string }> };

export const metadata = quiet("A shortlist on Apex");

async function Inside({ params }: Props) {
  const { slug, id } = await params;
  return (
    <InClub here={`/clubs/${slug}/shortlists/${id}`} slug={slug}>
      {(club) => (isId(id) ? <ShortlistPage club={club} id={id} /> : <NotHere />)}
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
