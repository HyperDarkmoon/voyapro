"use client";

import { useAuth } from "@/components/auth-provider";
import { PageSkeleton } from "@/components/ui";
import { DashboardView } from "@/features/dashboard";
import { LandingView } from "@/features/landing";

export default function HomePage() {
  const { user, loading } = useAuth();

  if (loading) return <PageSkeleton />;
  return user ? <DashboardView /> : <LandingView />;
}
