import { redirect } from "next/navigation";
import { requireRole } from "@/lib/server/auth/guards";
import { CHAT_ROLES } from "@/lib/server/portal-route";
import { PortalChat } from "@/features/portals/portal-chat";

export default async function Page() {
  const auth = await requireRole(CHAT_ROLES);
  if (!auth.ok) redirect(auth.response.status === 401 ? "/login" : "/");
  return <PortalChat user={auth.user} />;
}