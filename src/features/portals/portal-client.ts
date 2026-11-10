"use client";

import { useEffect, useState } from "react";
import type { AuthRole, AuthUser } from "@/lib/auth";
import type { Departure, PortalAssignment } from "@/lib/portals";

export interface PortalData {
  departures?: Departure[];
  users?: AuthUser[];
  assignments?: PortalAssignment[];
  dossiers?: { id: string; reference: string; packageName: string; departureId?: string }[];
  clients?: { id: string; name: string }[];
  agencies?: { id: string; name: string }[];
  guide?: { name: string; email: string } | null;
  profile?: { emergencyContact: string; passport: string; visa: string };
  roster?: { userId: string; departureId: string; reference: string; name: string; status: string; visaStatus: string; permitStatus: string; travellers: number; items: Record<string, boolean> }[];
  agency?: { id: string; name: string; commissionRate: number };
  client?: { name: string; email: string };
  clientId?: string;
  umrahDepartures?: { id: string; reference: string; packageName: string; departureDate: string; returnDate: string; makkahHotel: string; madinahHotel: string; transport?: string; depositAmount?: number; status: string }[];
  hotels?: { id: string; name: string; city: string; basePrice: number }[];
  trips?: { id: string; reference: string; checkIn: string; checkOut: string; status: string; total: number; paid: number; hotel: string;
    invoice: { number: string; total: number; paid: number; dueAt: string; status: string }[] }[];
  commissionBookings?: { id: string; reference: string }[];
  payouts?: { agencyId: string; bookingId: string; amount: number; paidAt: string }[];
  payments?: { bookingId: string; reference: string; amount: number; status: string; paidAt: string }[];
}

export class PortalRequestError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

export async function portalRequest<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const response = await fetch(path, {
    method, cache: "no-store", signal: AbortSignal.timeout(12000),
    ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new PortalRequestError(data?.error ?? "Service indisponible.", response.status);
  return data as T;
}

export function readPortalCache<T>(key: string): T | null {
  try { return JSON.parse(localStorage.getItem(key) ?? "null") as T | null; }
  catch { return null; }
}

export function writePortalCache(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch { /* Online use remains available when storage is disabled. */ }
}

export function portalCacheKey(user: AuthUser, portal: AuthRole = user.role) {
  return `voyapro.portal:${user.tenantId}:${user.id}:${portal}`;
}

export function usePortalData(user: AuthUser, revision = 0, portal: AuthRole = user.role) {
  const key = portalCacheKey(user, portal);
  const role = portal;
  const [view, setView] = useState<{ key: string; data?: PortalData; error?: string; offline?: boolean }>();
  useEffect(() => {
    let active = true;
    const load = () => {
      portalRequest<PortalData>(`/api/portals?portal=${encodeURIComponent(role)}`).then(data => {
        if (!active) return;
        if (role !== "admin") {
          // Identifiers and emergency contacts from the private profile remain online.
          writePortalCache(key, { ...data, profile: undefined });
        }
        setView({ key, data });
      }).catch(error => {
        if (!active) return;
        if (error instanceof PortalRequestError && [401, 403].includes(error.status)) writePortalCache(key, null);
        const data = !navigator.onLine && role !== "admin" ? readPortalCache<PortalData>(key) ?? undefined : undefined;
        setView({ key, data, offline: !!data, error: data ? undefined : error.message });
      });
    };
    load();
    window.addEventListener("online", load);
    return () => { active = false; window.removeEventListener("online", load); };
  }, [key, role, revision]);
  return view?.key === key ? view : undefined;
}
