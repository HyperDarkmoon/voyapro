import "server-only";

/**
 * Every account and record belongs to a workspace (`tenantId`).
 *
 * The current product is single-workspace: all accounts join
 * `DEFAULT_TENANT_ID` and the UI has no workspace selector. The field exists
 * everywhere so multi-tenant onboarding only has to assign a new id and scope
 * the queries that already filter on it.
 */
export const DEFAULT_TENANT_ID = "default";
