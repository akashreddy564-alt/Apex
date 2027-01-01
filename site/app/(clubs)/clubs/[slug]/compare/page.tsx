import { Later, quiet } from "@/components/account/later";
import { InClub } from "@/components/club/frame";
import { ComparePage } from "@/components/club/compare-page";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export const metadata = quiet("Compare routes on Apex");

async function Inside({ params, searchParams }: Props) {
  const { slug } = await params;
  const asked = await searchParams;
  return (
    <InClub here={`/clubs/${slug}/compare`} slug={slug}>
      {(club) => <ComparePage asked={asked} club={club} />}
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
