import { redirect } from "next/navigation";

import { Door } from "@/components/account/door";
import { Later, quiet } from "@/components/account/later";
import { safeNext } from "@/lib/account";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };
export const metadata = quiet("Sign in to Apex");

async function Inside({ searchParams }: Props) {
  const { next, why } = await searchParams;
  const to = safeNext(typeof next === "string" ? next : "/clubs");
  return (
    <div className="mx-auto w-full max-w-2xl px-5 pt-12 sm:px-8 sm:pt-20">
      <h1 className="sr-only">Sign in to Apex</h1>
      <Door back={typeof why === "string" ? why : undefined} evenOff here={to}>
        {() => redirect(to)}
      </Door>
    </div>
  );
}

export default function Page(props: Props) {
  return (
    <Later>
      <Inside {...props} />
    </Later>
  );
}
