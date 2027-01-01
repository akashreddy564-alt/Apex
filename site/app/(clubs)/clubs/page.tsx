import { Later, quiet } from "@/components/account/later";
import { Clubs } from "@/components/club/clubs-page";

export const metadata = { ...quiet("Hiking clubs on Apex"), description: "One place for your club’s routes, outings and what members thought of them." };

export default function Page() {
  return (
    <Later>
      <Clubs />
    </Later>
  );
}
