import { Later, quiet } from "@/components/account/later";
import { InClub, isId, NotHere } from "@/components/club/frame";
import { OutingView } from "@/components/club/outing-pages";

type Props = { params: Promise<{ slug: string; id: string }> };

export const metadata = quiet("An outing on Apex");

async function Inside({ params }: Props) {
  const { slug, id } = await params;
  return (
    <InClub here={`/clubs/${slug}/outings/${id}`} slug={slug}>
      {(club, me) => (isId(id) ? <OutingView club={club} id={id} me={me} /> : <NotHere />)}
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
