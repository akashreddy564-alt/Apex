import { Later, quiet } from "@/components/account/later";
import { InClub, isId, NotHere } from "@/components/club/frame";
import { RouteView } from "@/components/club/route-pages";

type Props = { params: Promise<{ slug: string; id: string }> };

export const metadata = quiet("A route on Apex");

async function Inside({ params }: Props) {
  const { slug, id } = await params;
  return (
    <InClub here={`/clubs/${slug}/routes/${id}`} slug={slug}>
      {(club) => (isId(id) ? <RouteView club={club} id={id} /> : <NotHere />)}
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
