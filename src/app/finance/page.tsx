import { Suspense } from "react";
import type { Metadata } from "next";
import { PageSkeleton } from "@/components/ui";
import { FinanceView } from "@/features/finance/finance-view";

export const metadata: Metadata = { title: "Finances" };

export default function FinancePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <FinanceView />
    </Suspense>
  );
}
