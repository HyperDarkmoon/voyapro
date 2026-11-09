import { NextResponse } from "next/server";
import { WORKSPACE_ROLES } from "@/lib/access";
import { requireRole } from "@/lib/server/auth/guards";
import { errorMessage, jsonResponse } from "@/lib/server/http";
import { isCollectionName } from "@/lib/server/collections";
import {
  generateId,
  getRecord,
  insertRecord,
  listRecords,
  type RecordWithId,
} from "@/lib/server/repository";
import { collectionSchemas, formatZodError } from "@/lib/server/schemas";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ collection: string }> };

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

  const { collection } = await params;
  if (!isCollectionName(collection)) {
    return jsonResponse({ error: "Collection inconnue." }, { status: 404 });
  }

  try {
    const records = await listRecords(auth.user.tenantId, collection);
    return jsonResponse({ collection, count: records.length, records });
  } catch (error) {
    console.error(`[api/${collection}]`, error);
    return jsonResponse({ error: errorMessage(error) }, { status: 503 });
  }
}

export async function POST(request: Request, { params }: Context): Promise<NextResponse> {
  const auth = await requireRole(WORKSPACE_ROLES);
  if (!auth.ok) return auth.response;

  const { collection } = await params;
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

  const input = body as Record<string, unknown>;
  const id =
    typeof input.id === "string" && input.id.trim().length > 0 ? input.id : generateId(collection);
  const parsed = collectionSchemas[collection].safeParse({ ...input, id });
  if (!parsed.success) {
    return jsonResponse({ error: formatZodError(parsed.error) }, { status: 400 });
  }

  try {
    const existing = await getRecord(auth.user.tenantId, collection, id);
    if (existing) {
      return jsonResponse({ error: `Un enregistrement ${id} existe déjà.` }, { status: 409 });
    }
    const record = await insertRecord(auth.user.tenantId, collection, parsed.data as RecordWithId);
    return jsonResponse({ record }, { status: 201 });
  } catch (error) {
    if (isDuplicateKey(error)) {
      return jsonResponse({ error: "Conflit : une valeur unique existe déjà." }, { status: 409 });
    }
    console.error(`[api/${collection}]`, error);
    return jsonResponse({ error: errorMessage(error) }, { status: 503 });
  }
}
