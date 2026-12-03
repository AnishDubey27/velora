import { Suspense } from "react";
import { LoginForm } from "./login-form";
import { isGuestModeEnabled } from "@/lib/guest";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ message?: string }>;
}) {
  const resolvedSearchParams = await searchParams;
  const guestModeEnabled = isGuestModeEnabled();

  return (
    <Suspense>
      <LoginForm
        initialMessage={resolvedSearchParams?.message}
        guestModeEnabled={guestModeEnabled}
      />
    </Suspense>
  );
}
