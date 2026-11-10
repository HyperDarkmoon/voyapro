"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "@/components/auth-provider";
import { Button, Card, Field, Input, Money, PageHeader, Select, useToast } from "@/components/ui";
import type { Departure, PortalAssignment } from "@/lib/portals";
import { PortalChat } from "./portal-chat";
import { BadgeVerifier } from "./portal-badge";
import { portalRequest, usePortalData } from "./portal-client";

const empty: Departure = { id: "", reference: "", packageName: "", departureDate: "", returnDate: "", guideId: "", makkahHotel: "", madinahHotel: "", transport: "", schedule: [], status: "draft" };
const initial: PortalAssignment = { userId: "", kind: "pilgrim", targetId: "" };
const fields = [
  ["reference", "Code du groupe"], ["packageName", "Forfait"], ["departureDate", "Départ"], ["returnDate", "Retour"],
  ["makkahHotel", "Hôtel à La Mecque"], ["madinahHotel", "Hôtel à Médine"], ["transport", "Transport"],
] as const;
const statuses = { draft: "Brouillon", confirmed: "Confirmé", travelling: "En voyage", completed: "Terminé", cancelled: "Annulé" };

export function PortalAdmin() {
  const { user } = useAuth();
  return user?.role === "admin" ? <AdminForms key={user.id} user={user} /> : null;
}

function AdminForms({ user }: { user: NonNullable<ReturnType<typeof useAuth>["user"]> }) {
  const [revision, setRevision] = useState(0);
  const view = usePortalData(user, revision);
  const [departure, setDeparture] = useState(empty);
  const [assignment, setAssignment] = useState(initial);
  const [payoutBooking, setPayoutBooking] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const [requests, setRequests] = useState<{ id: string; userId: string; userName?: string; userEmail?: string; departureId: string; traveller?: { fullName?: string }; status: string; createdAt: string }[]>([]);
  const data = view?.data;

  useEffect(() => {
    const timer = setTimeout(() => {
      void portalRequest<{ requests: typeof requests }>("/api/portals/umrah-requests")
        .then((result) => setRequests(result.requests))
        .catch(() => {});
    }, 0);
    return () => clearTimeout(timer);
  }, [revision]);

  async function command(path: string, body: unknown) {
    setBusy(true);
    try {
      await portalRequest(path, "POST", body);
      setRevision(value => value + 1);
      toast("Modification enregistrée.", "success");
      return true;
    } catch (error) {
      toast(error instanceof Error ? error.message : "Enregistrement impossible.", "danger");
      return false;
    } finally { setBusy(false); }
  }

  async function reviewRequest(id: string, action: "approve" | "reject") {
    setBusy(true);
    try {
      await portalRequest("/api/portals/umrah-requests", "PATCH", { id, action });
      toast(action === "approve" ? "Demande approuvée." : "Demande refusée.", "success");
      const result = await portalRequest<{ requests: typeof requests }>("/api/portals/umrah-requests");
      setRequests(result.requests);
      setRevision((value) => value + 1);
    } catch (error) {
      toast(error instanceof Error ? error.message : "Traitement impossible.", "danger");
    } finally {
      setBusy(false);
    }
  }

  async function submitDeparture(event: FormEvent) {
    event.preventDefault();
    if (await command("/api/portals", { action: "departure", data: { ...departure, id: departure.id || undefined } })) setDeparture(empty);
  }

  const accounts = data?.users ?? [];
  const targets = assignment.kind === "pilgrim" ? (data?.dossiers ?? []).map(row => ({ id: row.id, name: row.reference + " · " + row.packageName })) : assignment.kind === "client" ? data?.clients : data?.agencies;

  return <div className="space-y-5">
    <PageHeader eyebrow="Administration" title="Départs et affectations" subtitle="Organisez les groupes et choisissez les dossiers visibles dans les portails." />
    {view?.error && <p role="alert">{view.error}</p>}
    {!view && <p role="status">Chargement…</p>}
    {data && <>
      <Card className="space-y-3 p-5">
        <h2 className="font-semibold">Départs Omra</h2>
        <div className="divide-y divide-line">
          {data.departures?.map(row => <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
            <span>{row.reference} · {row.packageName} · {statuses[row.status]}</span>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" onClick={() => setDeparture(row)}>Modifier</Button>
              <Button variant="ghost" size="sm" disabled={busy || row.status === "cancelled"} onClick={() => { if (confirm("Archiver ce départ et fermer les nouveaux messages ?")) void command("/api/portals", { action: "archive", id: row.id }); }}>Archiver</Button>
            </div>
          </div>)}
        </div>
        <form className="grid gap-3 sm:grid-cols-2" onSubmit={submitDeparture}>
          <h3 className="font-semibold sm:col-span-2">{departure.id ? "Modifier le départ" : "Créer un départ"}</h3>
          {fields.map(([key, label]) => <Field key={key} label={label}><Input required={["reference", "packageName", "departureDate", "returnDate"].includes(key)} type={key.endsWith("Date") ? "date" : "text"} value={departure[key]} onChange={event => setDeparture({ ...departure, [key]: event.target.value })} /></Field>)}
          <Field label="Accompagnateur"><Select required value={departure.guideId} onChange={event => setDeparture({ ...departure, guideId: event.target.value })}>
            <option value="">Sélectionner</option>{accounts.filter(row => row.role === "guide").map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
          </Select></Field>
          <Field label="Statut"><Select value={departure.status} onChange={event => setDeparture({ ...departure, status: event.target.value as Departure["status"] })}>
            {Object.entries(statuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </Select></Field>
          <div className="space-y-2 sm:col-span-2">
            <h4 className="text-sm font-semibold">Programme du groupe</h4>
            {departure.schedule.map((item, index) => <div key={index} className="grid gap-2 sm:grid-cols-[1fr_1fr_2fr_auto]">
              {(["date", "time", "title"] as const).map(field => <Input key={field} aria-label={{ date: "Date", time: "Heure", title: "Activité" }[field]} required type={field === "title" ? "text" : field} value={item[field]} onChange={event => setDeparture({ ...departure, schedule: departure.schedule.map((row, i) => i === index ? { ...row, [field]: event.target.value } : row) })} />)}
              <Button type="button" variant="ghost" onClick={() => setDeparture({ ...departure, schedule: departure.schedule.filter((_, i) => i !== index) })}>Retirer</Button>
            </div>)}
            <Button type="button" variant="secondary" onClick={() => setDeparture({ ...departure, schedule: [...departure.schedule, { date: departure.departureDate, time: "09:00", title: "" }] })}>Ajouter une activité</Button>
          </div>
          <div className="flex gap-2"><Button type="submit" disabled={busy}>Enregistrer</Button><Button type="button" variant="ghost" onClick={() => setDeparture(empty)}>Nouveau</Button></div>
        </form>
      </Card>
      <Card className="space-y-4 p-5">
        <h2 className="font-semibold">Affectations</h2>
        {data.assignments?.map(row => <div key={row.userId} className="flex flex-wrap items-center gap-2 border-b border-line pb-2">
          <span className="mr-auto">{accounts.find(account => account.id === row.userId)?.name ?? row.userId} · {row.kind}</span>
          <Button variant="secondary" size="sm" onClick={() => setAssignment(row)}>Modifier</Button>
          <Button variant="ghost" size="sm" disabled={busy} onClick={() => { if (confirm("Retirer cette affectation ?")) void command("/api/portals", { action: "unlink", id: row.userId }); }}>Retirer</Button>
          {row.kind === "pilgrim" && <>
            <Button variant="secondary" size="sm" disabled={busy} onClick={() => void command("/api/umrah/badges/issue", { pilgrimId: row.userId })}>Émettre / renouveler le badge</Button>
            <Button variant="ghost" size="sm" disabled={busy} onClick={() => { if (confirm("Révoquer le badge ?")) void command("/api/umrah/badges/issue", { pilgrimId: row.userId, revoke: true }); }}>Révoquer</Button>
          </>}
        </div>)}
        <form className="grid gap-3 sm:grid-cols-2" onSubmit={event => { event.preventDefault(); void command("/api/portals", { action: "assignment", data: assignment }).then(ok => { if (ok) setAssignment(initial); }); }}>
          <Field label="Compte"><Select required value={assignment.userId} onChange={event => {
            const account = accounts.find(row => row.id === event.target.value);
            if (account && (account.role === "pilgrim" || account.role === "client" || account.role === "partnerships")) setAssignment({ userId: account.id, kind: account.role, targetId: "" });
          }}>
            <option value="">Sélectionner</option>{accounts.filter(row => ["pilgrim", "client", "partnerships"].includes(row.role)).map(row => <option key={row.id} value={row.id}>{row.name} · {row.role}</option>)}
          </Select></Field>
          <Field label={assignment.kind === "pilgrim" ? "Dossier Omra" : assignment.kind === "client" ? "Fiche client" : "Agence"}><Select required value={assignment.targetId} onChange={event => setAssignment({ ...assignment, targetId: event.target.value })}>
            <option value="">Sélectionner</option>{targets?.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
          </Select></Field>
          {assignment.kind === "pilgrim" && <>
            <Field label="Départ"><Select required value={assignment.departureId ?? ""} onChange={event => setAssignment({ ...assignment, departureId: event.target.value })}>
              <option value="">Sélectionner</option>{data.departures?.filter(row => row.status !== "cancelled").map(row => <option key={row.id} value={row.id}>{row.reference}</option>)}
            </Select></Field>
            {([["emergencyContact", "Contact d’urgence"], ["passport", "Passeport"], ["visa", "Visa"]] as const).map(([key, label]) => <Field key={key} label={label}><Input value={assignment[key] ?? ""} onChange={event => setAssignment({ ...assignment, [key]: event.target.value })} /></Field>)}
          </>}
          <div><Button type="submit" disabled={busy}>Attribuer</Button></div>
        </form>
      </Card>
      <Card className="space-y-3 p-5">
        <h2 className="font-semibold">Règlements de commissions</h2>
        {data.payouts?.map(row => <p key={row.bookingId} className="text-sm">
          {data.commissionBookings?.find(booking => booking.id === row.bookingId)?.reference ?? row.bookingId} · <Money value={row.amount} />
        </p>)}
        <Field label="Réservation"><Select value={payoutBooking} onChange={event => setPayoutBooking(event.target.value)}>
          <option value="">Sélectionner</option>
          {data.commissionBookings?.filter(row => !data.payouts?.some(payout => payout.bookingId === row.id)).map(row => <option key={row.id} value={row.id}>{row.reference}</option>)}
        </Select></Field>
        <Button disabled={busy || !payoutBooking} onClick={() => {
          if (confirm("Enregistrer cette commission comme déjà réglée ?"))
            void command("/api/portals", { action: "payout", id: payoutBooking }).then(ok => { if (ok) setPayoutBooking(""); });
        }}>Enregistrer un règlement</Button>
      </Card>
      <Card className="space-y-3 p-5">
        <h2 className="font-semibold">Demandes Omra</h2>
        {requests.length ? requests.map((request) => (
          <div key={request.id} className="flex flex-wrap items-center gap-2 border-b border-line pb-2">
            <span className="mr-auto">
              {request.userName ?? request.userId} · {request.traveller?.fullName ?? ""} · {request.status}
            </span>
            {request.status === "pending" && <>
              <Button size="sm" disabled={busy} onClick={() => void reviewRequest(request.id, "approve")}>Approuver</Button>
              <Button variant="ghost" size="sm" disabled={busy} onClick={() => void reviewRequest(request.id, "reject")}>Refuser</Button>
            </>}
          </div>
        )) : <p className="text-sm text-muted">Aucune demande.</p>}
      </Card>
      <BadgeVerifier user={user} departures={data.departures ?? []} />
      <PortalChat user={user} />
    </>}
  </div>;
}
