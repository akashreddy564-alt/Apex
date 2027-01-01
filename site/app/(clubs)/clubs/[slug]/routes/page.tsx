import { Later, quiet } from "@/components/account/later";
import { InClub } from "@/components/club/frame";
import { RoutesPage } from "@/components/club/route-pages";

type Props = { params: Promise<{ slug: string }> };

export const metadata = quiet("Club routes on Apex");

async function Inside({ params}: Props) {
  const { slug } = await params;
  return (
    <InClub here={`/clubs/${slug}/routes`} slug={slug}>
      {(club) => <RoutesPage club={club} />}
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
