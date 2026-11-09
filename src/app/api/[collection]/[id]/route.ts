import { NextResponse } from "next/server";
import { WORKSPACE_ROLES } from "@/lib/access";
import { requireRole } from "@/lib/server/auth/guards";
import { errorMessage, jsonResponse } from "@/lib/server/http";
import { isCollectionName } from "@/lib/server/collections";
import {
  deleteRecord,
  getRecord,
  putRecord,
  type RecordWithId,
} from "@/lib/server/repository";
import { collectionSchemas, formatZodError } from "@/lib/server/schemas";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ collection: string; id: string }> };

function isDuplicateKey(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: number }).code === 11000
  );
}

export async function GET(_request: Request, { params }: Context): Promise<NextResponse> {
  const auth = await requireRole(WORKSPACE_ROLES);
  if (!auth.ok) return auth.response;

  const { collection, id } = await params;
  if (!isCollectionName(collection)) {
    return jsonResponse({ error: "Collection inconnue." }, { status: 404 });
  }

  try {
    const record = await getRecord(auth.user.tenantId, collection, id);
    if (!record) return jsonResponse({ error: "Enregistrement introuvable." }, { status: 404 });
    return jsonResponse({ record });
  } catch (error) {
    console.error(`[api/${collection}/${id}]`, error);
    return jsonResponse({ error: errorMessage(error) }, { status: 503 });
  }
}

export async function PATCH(request: Request, { params }: Context): Promise<NextResponse> {
  const auth = await requireRole(WORKSPACE_ROLES);
  if (!auth.ok) return auth.response;

  const { collection, id } = await params;
  if (!isCollectionName(collection)) {
    return jsonResponse({ error: "Collection inconnue." }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "Corps JSON invalide." }, { status: 400 });
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return jsonResponse({ error: "Un objet JSON est attendu." }, { status: 400 });
  }

  const patchInput = { ...(body as Record<string, unknown>) };
  delete patchInput.id;

  try {
    const existing = await getRecord(auth.user.tenantId, collection, id);
    if (!existing) return jsonResponse({ error: "Enregistrement introuvable." }, { status: 404 });

    const parsedPatch = collectionSchemas[collection].partial().safeParse(patchInput);
    if (!parsedPatch.success) {
      return jsonResponse({ error: formatZodError(parsedPatch.error) }, { status: 400 });
    }

    const merged = { ...existing, ...parsedPatch.data, id };
    const parsedRecord = collectionSchemas[collection].safeParse(merged);
    if (!parsedRecord.success) {
      return jsonResponse({ error: formatZodError(parsedRecord.error) }, { status: 400 });
    }

    const record = await putRecord(
      auth.user.tenantId,
      collection,
      parsedRecord.data as RecordWithId,
    );
    return jsonResponse({ record });
  } catch (error) {
    if (isDuplicateKey(error)) {
      return jsonResponse({ error: "Conflit : une valeur unique existe déjà." }, { status: 409 });
    }
    console.error(`[api/${collection}/${id}]`, error);
    return jsonResponse({ error: errorMessage(error) }, { status: 503 });
  }
}

export async function DELETE(_request: Request, { params }: Context): Promise<NextResponse> {
  const auth = await requireRole(WORKSPACE_ROLES);
  if (!auth.ok) return auth.response;

  const { collection, id } = await params;
  if (!isCollectionName(collection)) {
    return jsonResponse({ error: "Collection inconnue." }, { status: 404 });
  }

  try {
    const deleted = await deleteRecord(auth.user.tenantId, collection, id);
    if (!deleted) return jsonResponse({ error: "Enregistrement introuvable." }, { status: 404 });
    return jsonResponse({ ok: true, id });
  } catch (error) {
    console.error(`[api/${collection}/${id}]`, error);
    return jsonResponse({ error: errorMessage(error) }, { status: 503 });
  }
}
