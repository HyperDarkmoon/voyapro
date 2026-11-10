"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "./auth-provider";
import { asRoute, PageSkeleton } from "./ui";
import { canAccessPage, roleHome } from "@/lib/access";

export function RoleGate({ path, children }: { path: string; children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const destination = !loading && !canAccessPage(user?.roles ?? user?.role, path)
    ? user ? roleHome(user?.roles ?? user?.role) : "/login"
    : null;

  useEffect(() => {
    if (destination) router.replace(asRoute(destination));
  }, [destination, router]);

  if (loading || destination) return <PageSkeleton />;
  return children;
}
