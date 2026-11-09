import { redirect } from "next/navigation";
import { requireRole } from "@/lib/server/auth/guards";
import { PortalHome } from "@/features/portals/portal-home";

export default async function Page() {
  const auth = await requireRole(["partnerships"]);
  if (!auth.ok) redirect(auth.response.status === 401 ? "/login" : "/");
  return <PortalHome portal="partnerships" />;
}
