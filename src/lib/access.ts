import type { AuthRole } from "./auth";

/** Snapshot access is an internal staff privilege. */
export const WORKSPACE_ROLES = ["admin", "operations", "finance"] as const satisfies readonly AuthRole[];

const ROUTES: Record<AuthRole, readonly string[]> = {
  admin: ["/", "/reservations", "/hotels", "/clients", "/agencies", "/finance", "/umrah", "/assistant", "/settings", "/chat"],
  operations: ["/", "/reservations", "/hotels", "/clients", "/agencies", "/finance", "/umrah", "/assistant", "/settings"],
  finance: ["/finance", "/settings"],
  partnerships: ["/business"],
  guide: ["/guide", "/chat"],
  client: ["/client"],
  pilgrim: ["/pilgrim", "/chat"],
};

function normalizeRoles(role: AuthRole | AuthRole[] | undefined): AuthRole[] {
  if (Array.isArray(role)) return role.length ? role : ["client"];
  return role ? [role] : ["operations"];
}

export function roleHome(role: AuthRole | AuthRole[] | undefined) {
  const roles = normalizeRoles(role);
  return ROUTES[roles[0]][0];
}

export function canAccessPage(role: AuthRole | AuthRole[] | undefined, pathname: string) {
  if (pathname === "/settings/portals" || pathname.startsWith("/settings/portals/")) return normalizeRoles(role).includes("admin");
  if ((pathname === "/settings/accounts" || pathname.startsWith("/settings/accounts/"))) return normalizeRoles(role).includes("admin");
  const roles = normalizeRoles(role);
  return roles.some(roleItem => {
    const roots = ROUTES[roleItem];
    return roots.some(root => pathname === root || (root !== "/" && pathname.startsWith(root + "/")));
  });
}

export function hasWorkspaceAccess(role: AuthRole | AuthRole[] | undefined) {
  const roles = Array.isArray(role) ? role : role ? [role] : [];
  return roles.some(item => WORKSPACE_ROLES.some(allowed => allowed === item));
}
