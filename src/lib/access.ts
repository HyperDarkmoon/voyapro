import type { AuthRole } from "./auth";

/** Snapshot access is an internal staff privilege. */
export const WORKSPACE_ROLES = ["admin", "operations", "finance"] as const satisfies readonly AuthRole[];

const ROUTES: Record<AuthRole, readonly string[]> = {
  admin: ["/", "/reservations", "/hotels", "/clients", "/agencies", "/finance", "/umrah", "/assistant", "/settings"],
  operations: ["/", "/reservations", "/hotels", "/clients", "/agencies", "/finance", "/umrah", "/assistant", "/settings"],
  finance: ["/finance", "/settings"],
  partnerships: ["/business"],
  guide: ["/guide"],
  client: ["/client"],
  pilgrim: ["/pilgrim"],
};

export function roleHome(role: AuthRole) {
  return ROUTES[role][0];
}

export function canAccessPage(role: AuthRole | undefined, pathname: string) {
  if (pathname === "/settings/portals" || pathname.startsWith("/settings/portals/")) return role === "admin";
  if ((pathname === "/settings/accounts" || pathname.startsWith("/settings/accounts/"))) return role === "admin";
  const roots = role ? ROUTES[role] : ROUTES.operations;
  return roots.some(root => pathname === root || (root !== "/" && pathname.startsWith(root + "/")));
}

export function hasWorkspaceAccess(role: AuthRole) {
  return WORKSPACE_ROLES.some(allowed => allowed === role);
}
