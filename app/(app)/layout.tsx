import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AppShell } from "@/components/layout/AppShell";
import { countTransactionsToReview } from "@/lib/data/bankTransactions";

// This optional badge is streamed separately. It cannot hold up the shell.
async function ReviewBadge() {
  const count = await countTransactionsToReview().catch(() => 0);
  return count > 0 ? <> ({count})</> : null;
}

export default async function ProtectedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { orgId, userId, redirectToSignIn } = await auth();
  if (!userId) return redirectToSignIn();
  if (!orgId) redirect("/onboarding");

  return (
    <AppShell
      workspace={orgId + ":" + userId}
      reviewBadge={
        <Suspense fallback={null}>
          <ReviewBadge />
        </Suspense>
      }
    >
      {children}
    </AppShell>
  );
}
