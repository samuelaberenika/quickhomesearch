import { cookies } from "next/headers";
import { COOKIE, tokenIsValid } from "../lib/auth";
import Gate from "./Gate";
import SearchApp from "./SearchApp";

export const dynamic = "force-dynamic";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ wrong?: string }>;
}) {
  const jar = await cookies();
  if (!tokenIsValid(jar.get(COOKIE)?.value)) {
    const params = await searchParams;
    return <Gate wrong={params.wrong === "1"} />;
  }

  return (
    <main className="wrap">
      <SearchApp
        pricesEnabled={Boolean(process.env.SEARCHAPI_KEY)}
        passcodeSet={Boolean(process.env.APP_PASSCODE)}
      />
    </main>
  );
}
