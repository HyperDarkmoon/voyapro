import { NextResponse } from "next/server";

export function jsonResponse(data: unknown, init?: ResponseInit): NextResponse {
  const headers = new Headers(init?.headers);
  headers.set("Cache-Control", "no-store");
  return NextResponse.json(data, { ...init, headers });
}

export function errorResponse(message: string, status = 400): NextResponse {
  return jsonResponse({ error: message }, { status });
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Erreur inconnue.";
}
