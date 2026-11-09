import { redirect } from "next/navigation";
import { requireRole } from "@/lib/server/auth/guards";
import { AccountsView } from "@/features/settings/accounts-view";

export default async function AccountsPage() {
  const auth = await requireRole(["admin"]);
  if (!auth.ok) redirect(auth.response.status === 401 ? "/login" : "/");
  return <AccountsView />;
}
