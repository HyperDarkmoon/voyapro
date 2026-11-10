"use client";
import { t } from "@/lib/locale";
import { useLanguage } from "@/components/language";


import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "@/components/auth-provider";
import { Badge, Button, Card, Field, FilterChips, Input, Money, PageHeader, Select, useToast } from "@/components/ui";
import type { Departure, PortalAssignment } from "@/lib/portals";
import { BadgeVerifier } from "./portal-badge";
import { portalRequest, usePortalData } from "./portal-client";

const empty: Departure = { id: "", reference: "", packageName: "", departureDate: "", returnDate: "", guideId: "", makkahHotel: "", madinahHotel: "", transport: "", schedule: [], status: "draft" };
const initial: PortalAssignment = { userId: "", kind: "pilgrim", targetId: "" };
const fields = [
  ["reference", "Code du groupe"], ["packageName", "Forfait"], ["departureDate", "Départ"], ["returnDate", "Retour"],
  ["makkahHotel", "Hôtel à La Mecque"], ["madinahHotel", "Hôtel à Médine"], ["transport", "Transport"],
] as const;
const statuses = { draft: "Brouillon", confirmed: "Confirmé", travelling: "En voyage", completed: "Terminé", cancelled: "Annulé" };

const ELIGIBLE_KINDS = ["pilgrim", "client", "partnerships"] as const;
type EligibleKind = (typeof ELIGIBLE_KINDS)[number];
type RequestFilter = "pending" | "approved" | "rejected";

interface UmrahRequest {
  id: string;
  userId: string;
  userName?: string;
  userEmail?: string;
  departureId: string;
  departureReference?: string;
  packageName?: string;
  dossierId?: string;
  status: "pending" | "pending_payment" | "approved" | "rejected";
  createdAt: string;
  traveller?: { fullName?: string; emergencyContact?: string };
  depositAmount?: number;
  depositPaidAt?: string;
  rejectionReason?: string;
}

interface DossierOption {
  id: string;
  reference: string;
  packageName: string;
  departureId?: string;
}

const requestStatus: Record<UmrahRequest["status"], { label: string; tone: "warning" | "success" | "danger" | "info" }> = {
  pending: { label: "En attente", tone: "warning" },
  pending_payment: { label: "Paiement en attente", tone: "info" },
  approved: { label: "Approuvée", tone: "success" },
  rejected: { label: "Refusée", tone: "danger" },
};

const requestFilters: { value: RequestFilter; label: string }[] = [
  { value: "pending", label: "En attente" },
  { value: "approved", label: "Approuvées" },
  { value: "rejected", label: "Refusées" },
];

function accountRoles(account: { role: string; roles?: string[] }): string[] {
  return account.roles ?? [account.role];
}

function accountKinds(account: { role: string; roles?: string[] }): EligibleKind[] {
  const roles = accountRoles(account);
  return ELIGIBLE_KINDS.filter(kind => roles.includes(kind));
}

export function PortalAdmin() {
  useLanguage();
  const { user } = useAuth();
  return user?.role === "admin" ? <AdminForms key={user.id} user={user} /> : null;
}

function AdminForms({ user }: { user: NonNullable<ReturnType<typeof useAuth>["user"]> }) {
  useLanguage();
  const [revision, setRevision] = useState(0);
  const view = usePortalData(user, revision);
  const [departure, setDeparture] = useState(empty);
  const [assignment, setAssignment] = useState(initial);
  const [payoutBooking, setPayoutBooking] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmation, setConfirmation] = useState<{ message: string; action: () => void } | null>(null);
  const toast = useToast();
  const [requests, setRequests] = useState<UmrahRequest[]>([]);
  const [requestFilter, setRequestFilter] = useState<RequestFilter>("pending");
  const [requestDepartures, setRequestDepartures] = useState<Record<string, string>>({});
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const data = view?.data;

  useEffect(() => {
    const timer = setTimeout(() => {
      void portalRequest<{ requests: UmrahRequest[] }>("/api/portals/umrah-requests")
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

  async function reviewRequest(id: string, action: "approve" | "reject", reason = "") {
    setBusy(true);
    try {
      await portalRequest("/api/portals/umrah-requests", "PATCH", action === "reject" ? { id, action, reason } : { id, action });
      toast(action === "approve" ? "Demande approuvée." : "Demande refusée.", "success");
      const result = await portalRequest<{ requests: UmrahRequest[] }>("/api/portals/umrah-requests");
      setRequests(result.requests);
      setRejectingId(null);
      setRejectionReason("");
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
  const dossiers = (data?.dossiers ?? []) as DossierOption[];
  const guides = accounts.filter(account => accountRoles(account).includes("guide"));
  const eligibleAccounts = accounts.filter(account => accountKinds(account).length > 0);
  const selectedAccount = accounts.find(account => account.id === assignment.userId);
  const selectedKinds = selectedAccount ? accountKinds(selectedAccount) : [];
  const targets = assignment.kind === "pilgrim"
    ? dossiers.map(row => ({ id: row.id, name: row.reference + " · " + row.packageName }))
    : assignment.kind === "client" ? (data?.clients ?? []) : (data?.agencies ?? []);
  const visibleRequests = requests.filter(request => requestFilter === "pending" ? ["pending", "pending_payment"].includes(request.status) : request.status === requestFilter);
  const requestCounts = requestFilters.map(option => ({ ...option, count: requests.filter(request => option.value === "pending" ? ["pending", "pending_payment"].includes(request.status) : request.status === option.value).length }));

  return <div className="space-y-5">
    <PageHeader eyebrow={t("Administration")} title={t("Départs et affectations")} subtitle={t("Organisez les groupes et choisissez les dossiers visibles dans les portails.")} />
    {t(view?.error && <p role="alert">{t(view.error)}</p>)}
    {t(!view && <p role="status">{t("Chargement…")}</p>)}
    {t(data && <>
      <Card className="space-y-3 p-5">
        <h2 className="font-semibold">{t("Départs Omra")}</h2>
        <div className="divide-y divide-line">
          {data.departures?.map(row => {
            const guide = accounts.find(account => account.id === row.guideId);
            const pilgrimCount = data.assignments?.filter(item => item.kind === "pilgrim" && item.departureId === row.id).length ?? 0;
            return <div key={row.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
              <div className="min-w-0 space-y-1">
                <p className="font-medium">{row.reference} · {row.packageName}</p>
                <p className="text-xs text-muted">{row.departureDate} → {row.returnDate} · {t(statuses[row.status])} · {t("Pèlerins")} : {pilgrimCount}</p>
                <p className="text-xs text-muted">{t("Accompagnateur")} : {guide?.name ?? t("Non assigné")}</p>
              </div>
              <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                <div className="w-full sm:w-auto sm:flex-1">
                  <Select aria-label={t("Accompagnateur")} value={row.guideId} disabled={busy} onChange={event => void command("/api/portals", { action: "departure", data: { ...row, guideId: event.target.value } })}>
                    {guides.map(account => <option key={account.id} value={account.id}>{account.name}</option>)}
                  </Select>
                </div>
                <Button variant="secondary" size="sm" onClick={() => setDeparture(row)}>{t("Modifier")}</Button>
                <Button variant="ghost" size="sm" disabled={busy || row.status === "cancelled"} onClick={() => setConfirmation({ message: "Archiver ce départ et fermer les nouveaux messages ?", action: () => void command("/api/portals", { action: "archive", id: row.id }) })}>{t("Archiver")}</Button>
              </div>
            </div>;
          })}
        </div>
        <form className="grid gap-3 sm:grid-cols-2" onSubmit={submitDeparture}>
          <h3 className="font-semibold sm:col-span-2">{t(departure.id ? "Modifier le départ" : "Créer un départ")}</h3>
          {fields.map(([key, label]) => <Field key={key} label={label}><Input required={["reference", "packageName", "departureDate", "returnDate"].includes(key)} type={key.endsWith("Date") ? "date" : "text"} value={departure[key]} onChange={event => setDeparture({ ...departure, [key]: event.target.value })} /></Field>)}
          <Field label={t("Accompagnateur")}><Select required value={departure.guideId} onChange={event => setDeparture({ ...departure, guideId: event.target.value })}>
            <option value="">{t("Sélectionner")}</option>{guides.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
          </Select></Field>
          <Field label={t("Statut")}><Select value={departure.status} onChange={event => setDeparture({ ...departure, status: event.target.value as Departure["status"] })}>
            {Object.entries(statuses).map(([key, label]) => <option key={key} value={key}>{t(label)}</option>)}
          </Select></Field>
          <div className="space-y-2 sm:col-span-2">
            <h4 className="text-sm font-semibold">{t("Programme du groupe")}</h4>
            {departure.schedule.map((item, index) => <div key={index} className="grid gap-2 sm:grid-cols-[1fr_1fr_2fr_auto]">
              {(["date", "time", "title"] as const).map(field => <Input key={field} aria-label={{ date: "Date", time: "Heure", title: "Activité" }[field]} required type={field === "title" ? "text" : field} value={item[field]} onChange={event => setDeparture({ ...departure, schedule: departure.schedule.map((row, i) => i === index ? { ...row, [field]: event.target.value } : row) })} />)}
              <Button type="button" variant="ghost" onClick={() => setDeparture({ ...departure, schedule: departure.schedule.filter((_, i) => i !== index) })}>{t("Retirer")}</Button>
            </div>)}
            <Button type="button" variant="secondary" onClick={() => setDeparture({ ...departure, schedule: [...departure.schedule, { date: departure.departureDate, time: "09:00", title: "" }] })}>{t("Ajouter une activité")}</Button>
          </div>
          <div className="flex gap-2"><Button type="submit" disabled={busy}>{t("Enregistrer")}</Button><Button type="button" variant="ghost" onClick={() => setDeparture(empty)}>{t("Nouveau")}</Button></div>
        </form>
      </Card>
      <Card className="space-y-4 p-5">
        <h2 className="font-semibold">{t("Affectations")}</h2>
        {data.assignments?.map(row => {
          const account = accounts.find(item => item.id === row.userId);
          const dossier = row.kind === "pilgrim" ? dossiers.find(item => item.id === row.targetId) : undefined;
          const client = row.kind === "client" ? data.clients?.find(item => item.id === row.targetId) : undefined;
          const agency = row.kind === "partnerships" ? data.agencies?.find(item => item.id === row.targetId) : undefined;
          const targetName = dossier ? dossier.reference + " · " + dossier.packageName : client?.name ?? agency?.name ?? row.targetId;
          const departure = data.departures?.find(item => item.id === row.departureId);
          return <div key={`${row.userId}:${row.kind}`} className="flex flex-wrap items-center gap-2 border-b border-line pb-2">
            <div className="mr-auto min-w-0 space-y-0.5">
              <p><span className="font-medium">{account?.name ?? row.userId}</span> · {t(row.kind)}</p>
              <p className="text-xs text-muted">{targetName}{departure ? " · " + departure.reference : ""}</p>
            </div>
            <Button variant="secondary" size="sm" onClick={() => setAssignment(row)}>{t("Modifier")}</Button>
            <Button variant="ghost" size="sm" disabled={busy} onClick={() => setConfirmation({ message: "Retirer cette affectation ?", action: () => void command("/api/portals", { action: "unlink", id: row.userId, kind: row.kind }) })}>{t("Retirer")}</Button>
            {t(row.kind === "pilgrim" && <>
              <Button variant="secondary" size="sm" disabled={busy} onClick={() => void command("/api/umrah/badges/issue", { pilgrimId: row.userId })}>{t("Émettre / renouveler le badge")}</Button>
              <Button variant="ghost" size="sm" disabled={busy} onClick={() => setConfirmation({ message: "Révoquer le badge ?", action: () => void command("/api/umrah/badges/issue", { pilgrimId: row.userId, revoke: true }) })}>{t("Révoquer")}</Button>
            </>)}
          </div>;
        })}
        <form className="grid gap-3 sm:grid-cols-2" onSubmit={event => { event.preventDefault(); void command("/api/portals", { action: "assignment", data: assignment }).then(ok => { if (ok) setAssignment(initial); }); }}>
          <Field label={t("Compte")}><Select required value={assignment.userId} onChange={event => {
            const account = accounts.find(row => row.id === event.target.value);
            const kinds = account ? accountKinds(account) : [];
            if (account && kinds.length) {
              const primary = kinds.find(kind => kind === account.role);
              setAssignment({ userId: account.id, kind: primary ?? kinds[0], targetId: "" });
            }
          }}>
            <option value="">{t("Sélectionner")}</option>{eligibleAccounts.map(row => <option key={row.id} value={row.id}>{row.name} · {accountKinds(row).map(kind => t(kind)).join(" / ")}</option>)}
          </Select></Field>
          <Field label={t("Rôle")}><Select required value={assignment.kind} disabled={!assignment.userId} onChange={event => {
            const kind = event.target.value as EligibleKind;
            setAssignment({ userId: assignment.userId, kind, targetId: "" });
          }}>
            {selectedKinds.length ? selectedKinds.map(kind => <option key={kind} value={kind}>{t(kind)}</option>) : <option value={assignment.kind}>{t(assignment.kind)}</option>}
          </Select></Field>
          <Field label={assignment.kind === "pilgrim" ? "Dossier Omra" : assignment.kind === "client" ? "Fiche client" : "Agence"}><Select required value={assignment.targetId} onChange={event => {
            const value = event.target.value;
            if (assignment.kind === "pilgrim") {
              const dossier = dossiers.find(item => item.id === value);
              setAssignment({ ...assignment, targetId: value, departureId: dossier?.departureId || undefined });
            } else setAssignment({ ...assignment, targetId: value });
          }}>
            <option value="">{t("Sélectionner")}</option>{targets.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
          </Select></Field>
          {t(assignment.kind === "pilgrim" && <>
            <Field label={t("Départ")}><Select required value={assignment.departureId ?? ""} onChange={event => setAssignment({ ...assignment, departureId: event.target.value })}>
              <option value="">{t("Sélectionner")}</option>{data.departures?.filter(row => row.status !== "cancelled").map(row => <option key={row.id} value={row.id}>{row.reference} · {row.packageName}</option>)}
            </Select></Field>
            {([["emergencyContact", "Contact d’urgence"], ["passport", "Passeport"], ["visa", "Visa"]] as const).map(([key, label]) => <Field key={key} label={label}><Input value={assignment[key] ?? ""} onChange={event => setAssignment({ ...assignment, [key]: event.target.value })} /></Field>)}
          </>)}
          <div><Button type="submit" disabled={busy}>{t("Attribuer")}</Button></div>
        </form>
      </Card>
      <Card className="space-y-3 p-5">
        <h2 className="font-semibold">{t("Règlements de commissions")}</h2>
        {data.payouts?.map(row => <p key={row.bookingId} className="text-sm">
          {t(data.commissionBookings?.find(booking => booking.id === row.bookingId)?.reference ?? row.bookingId)} · <Money value={row.amount} />
        </p>)}
        <Field label={t("Réservation")}><Select value={payoutBooking} onChange={event => setPayoutBooking(event.target.value)}>
          <option value="">{t("Sélectionner")}</option>
          {data.commissionBookings?.filter(row => !data.payouts?.some(payout => payout.bookingId === row.id)).map(row => <option key={row.id} value={row.id}>{row.reference}</option>)}
        </Select></Field>
        <Button disabled={busy || !payoutBooking} onClick={() => setConfirmation({
          message: "Enregistrer cette commission comme déjà réglée ?",
          action: () => void command("/api/portals", { action: "payout", id: payoutBooking }).then(ok => { if (ok) setPayoutBooking(""); }),
        })}>{t("Enregistrer un règlement")}</Button>
      </Card>
      <Card className="space-y-3 p-5">
        <h2 className="font-semibold">{t("Demandes Omra")}</h2>
        <FilterChips options={requestCounts} value={requestFilter} onChange={setRequestFilter} />
        {visibleRequests.length ? visibleRequests.map((request) => {
          const meta = requestStatus[request.status];
          const dossierId = request.dossierId;
          const assignment = data.assignments?.find(row => row.kind === "pilgrim" && row.userId === request.userId);
          const currentDeparture = data.departures?.find(row => row.id === assignment?.departureId);
          const requestDeparture = data.departures?.find(row => row.id === request.departureId);
          const departureLabel = request.departureReference ?? requestDeparture?.reference;
          const packageName = request.packageName ?? requestDeparture?.packageName;
          const selectedDepartureId = requestDepartures[request.id] ?? assignment?.departureId ?? request.departureId;
          return <div key={request.id} className="space-y-3 border-b border-line pb-3">
            <div className="flex flex-wrap items-start gap-2">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{request.userName ?? request.userEmail ?? request.userId}</span>
                  <Badge tone={meta.tone}>{t(meta.label)}</Badge>
                  <Badge tone={request.depositPaidAt ? "success" : "warning"}>{t(request.depositPaidAt ? "Acompte payé" : "Acompte en attente")}</Badge>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {[
                    { label: "Acompte payé", done: !!request.depositPaidAt },
                    { label: "Approuvé", done: request.status === "approved" },
                    { label: "Affecté à un départ", done: !!assignment },
                    { label: "Badge émis", done: false },
                  ].map((step, index) => (
                    <span key={step.label} className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs ${step.done ? "bg-emerald-50 text-emerald-700" : "bg-canvas text-muted"}`}>
                      {step.done ? "✓" : index + 1} {t(step.label)}
                    </span>
                  ))}
                </div>
                <p className="text-xs text-muted">{t("Départ")} : {departureLabel ?? "—"}{packageName ? " · " + packageName : ""}</p>
                <p className="text-xs text-muted">{t("Voyageur")} : {request.traveller?.fullName ?? "—"}</p>
                {request.status === "rejected" && request.rejectionReason && <p className="text-xs text-red-700">{t("Motif du refus")} : {request.rejectionReason}</p>}
              </div>
            </div>
            {request.status === "pending" && <div className="flex flex-wrap items-end gap-2">
              <Button size="sm" disabled={busy} onClick={() => void reviewRequest(request.id, "approve")}>{t("Approuver")}</Button>
              {rejectingId === request.id ? <>
                <div className="min-w-0 flex-1 sm:max-w-xs">
                  <Field label={t("Motif du refus")}><Input value={rejectionReason} onChange={event => setRejectionReason(event.target.value)} placeholder={t("Motif du refus (facultatif)")} /></Field>
                </div>
                <Button variant="danger" size="sm" disabled={busy} onClick={() => void reviewRequest(request.id, "reject", rejectionReason)}>{t("Confirmer le refus")}</Button>
                <Button variant="ghost" size="sm" disabled={busy} onClick={() => { setRejectingId(null); setRejectionReason(""); }}>{t("Annuler")}</Button>
              </> : <Button variant="ghost" size="sm" disabled={busy} onClick={() => { setRejectingId(request.id); setRejectionReason(""); }}>{t("Refuser")}</Button>}
            </div>}
            {request.status === "approved" && <div className="space-y-3 rounded-xl bg-canvas p-3">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span>{t("Départ actuel")} : <span className="font-medium">{currentDeparture?.reference ?? t("Non assigné")}</span></span>
                {dossierId && <span className="text-xs text-muted">{t("Dossier")} : {dossierId}</span>}
              </div>
              <div className="flex flex-wrap items-end gap-2">
                <div className="min-w-0 flex-1 sm:max-w-xs">
                  <Field label={t(assignment ? "Nouveau départ" : "Départ")}><Select value={selectedDepartureId} disabled={!dossierId || busy} onChange={event => setRequestDepartures(previous => ({ ...previous, [request.id]: event.target.value }))}>
                    <option value="">{t("Sélectionner")}</option>
                    {data.departures?.filter(row => row.status !== "cancelled").map(row => <option key={row.id} value={row.id}>{row.reference} · {row.packageName}</option>)}
                  </Select></Field>
                </div>
                <Button size="sm" disabled={busy || !dossierId || !selectedDepartureId} onClick={() => dossierId && void command("/api/portals", { action: "assignment", data: { userId: request.userId, kind: "pilgrim", targetId: dossierId, departureId: selectedDepartureId } })}>
                  {t(assignment ? "Réaffecter" : "Affecter au départ")}
                </Button>
                {assignment && <Button variant="ghost" size="sm" disabled={busy} onClick={() => setConfirmation({ message: "Retirer l’affectation de ce pèlerin ?", action: () => void command("/api/portals", { action: "unlink", id: request.userId, kind: "pilgrim" }) })}>{t("Retirer l’affectation")}</Button>}
              </div>
              {!dossierId && <p className="text-xs text-amber-700">{t("Dossier introuvable : approuvez d’abord la demande ou rechargez la page avant d’affecter ce pèlerin.")}</p>}
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="secondary" size="sm" disabled={busy || !assignment} onClick={() => void command("/api/umrah/badges/issue", { pilgrimId: request.userId })}>{t("Émettre le badge")}</Button>
                <Button variant="ghost" size="sm" disabled={busy || !assignment} onClick={() => setConfirmation({ message: "Révoquer le badge ?", action: () => void command("/api/umrah/badges/issue", { pilgrimId: request.userId, revoke: true }) })}>{t("Révoquer")}</Button>
                {!assignment && <p className="text-xs text-muted">{t("Affectez d’abord ce pèlerin à un départ pour émettre son badge.")}</p>}
              </div>
            </div>}
          </div>;
        }) : <p className="text-sm text-muted">{t("Aucune demande dans cette catégorie.")}</p>}
      </Card>
      <BadgeVerifier user={user} departures={data.departures ?? []} />
    </>)}
    {confirmation && (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
        <Card className="max-w-md space-y-4 p-5">
          <p className="text-sm">{confirmation.message}</p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setConfirmation(null)}>{t("Annuler")}</Button>
            <Button variant="danger" onClick={() => { const action = confirmation.action; setConfirmation(null); action(); }}>{t("Confirmer")}</Button>
          </div>
        </Card>
      </div>
    )}
  </div>;
}
