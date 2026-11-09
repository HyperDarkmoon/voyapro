import { redirect } from "next/navigation";
import { requireRole } from "@/lib/server/auth/guards";
import { PortalAdmin } from "@/features/portals/portal-admin";

export default async function Page() {
  const auth = await requireRole(["admin"]);
  if (!auth.ok) redirect(auth.response.status === 401 ? "/login" : "/");
  return <PortalAdmin />;
}
