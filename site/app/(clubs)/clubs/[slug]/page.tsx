import { Later, quiet } from "@/components/account/later";
import { InClub } from "@/components/club/frame";
import { ClubHome } from "@/components/club/home";

type Props = { params: Promise<{ slug: string }> };

export const metadata = quiet("A club on Apex");

async function Inside({ params }: Props) {
  const { slug } = await params;
  return (
    <InClub here={`/clubs/${slug}`} slug={slug}>
      {(club) => <ClubHome club={club} />}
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
