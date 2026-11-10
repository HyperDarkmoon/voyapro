export const AUTH_ROLES = ["admin", "operations", "finance", "partnerships", "guide", "client", "pilgrim"] as const;

export type AuthRole = (typeof AUTH_ROLES)[number];

export interface AuthUser {
  id: string;
  name: string;
  avatar?: number | string;
  email: string;
  role: AuthRole;
  roles?: AuthRole[];
  tenantId: string;
  createdAt: string;
}

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export const AUTH_ROLE_LABELS: Record<AuthRole, string> = {
  admin: "Administrateur",
  operations: "Opérations",
  finance: "Finance",
  partnerships: "Partenariats",
  guide: "Accompagnateur",
  client: "Client",
  pilgrim: "Pèlerin",
};

export function isAuthRole(value: unknown): value is AuthRole {
  return typeof value === "string" && (AUTH_ROLES as readonly string[]).includes(value);
}
