import { getLanguage, type Language } from "./locale";
import { formatDate, formatMoney } from "./format";
import type { Database, UmrahRegistration } from "./types";

export interface UmrahConversation {
  registrationIds: string[];
}
export interface WorkspaceAnswer {
  text: string;
  bullets: string[];
  chips: string[];
  links: { href: string; label: string }[];
  context: UmrahConversation;
}
const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
const statusLabels = {
  en: {
    draft: "Draft",
    confirmed: "Confirmed",
    travelling: "Travelling",
    completed: "Completed",
    cancelled: "Cancelled",
    pending: "Pending",
    approved: "Approved",
    rejected: "Rejected",
  },
  fr: {
    draft: "Brouillon",
    confirmed: "Confirmé",
    travelling: "En voyage",
    completed: "Terminé",
    cancelled: "Annulé",
    pending: "En attente",
    approved: "Obtenu",
    rejected: "Refusé",
  },
};

/** Operational answers stay on the device: Gemini never needs client identities. */
export function umrahWorkspaceAnswer(
  db: Database,
  question: string,
  previous?: UmrahConversation | null,
  language: Language = getLanguage(),
): WorkspaceAnswer | null {
  const query = normalize(question),
    en = language === "en";
  const explicit = /\b(umrah|omra|omrah|oumra)\b|عمرة|عمره/.test(query);
  const followUp =
    !!previous &&
    /\b(his|her|their|he|she|they|visa|permit|status|payment|paid|son|sa|ses|statut|permis|paiement|regle|paye)\b/.test(
      query,
    ) &&
    !/\b(hotel|revenue|revenu|occupation|invoice|facture)\b/.test(query);
  // General ritual/travel questions continue to the practical guide/AI.
  const operational =
    /\b(who|client|clients|customer|customers|pilgrim|pilgrims|status|visa|permit|registered|registration|signed|list|payment|paid|qui|statut|dossier|dossiers|inscrit|inscrits|inscription|permis|paye|regle|liste|voyageur|voyageurs)\b/.test(
      query,
    );
  const all = db.umrahRegistrations ?? [];
  const named = all.filter((row) => {
    const client = db.clients.find((c) => c.id === row.clientId);
    return [
      row.reference,
      client ? `${client.firstName} ${client.lastName}` : "",
      client?.firstName,
      client?.lastName,
    ].some(
      (value) =>
        value &&
        normalize(value).length >= 3 &&
        ` ${query.replace(/[^\p{L}\p{N}-]+/gu, " ")} `.includes(
          ` ${normalize(value).replace(/[^\p{L}\p{N}-]+/gu, " ")} `,
        ),
    );
  });
  if (!(explicit && operational) && !followUp && !(operational && named.length))
    return null;
  let rows: UmrahRegistration[] = named.length
    ? named
    : !explicit && previous
      ? all.filter((row) => previous.registrationIds.includes(row.id))
      : all;
  const filters: [RegExp, UmrahRegistration["status"]][] = [
    [/\b(cancelled|canceled|annule|annules)\b/, "cancelled"],
    [/\b(draft|brouillon)\b/, "draft"],
    [/\b(confirmed|confirme|confirmes)\b/, "confirmed"],
    [/\b(completed|termine|termines)\b/, "completed"],
    [/\b(travelling|traveling|en voyage)\b/, "travelling"],
  ];
  const statusFilter = filters.find(([pattern]) => pattern.test(query));
  if (statusFilter) rows = rows.filter((row) => row.status === statusFilter[1]);
  else if (/\b(active|actif|actifs|actives)\b/.test(query))
    rows = rows.filter(
      (row) => !["cancelled", "completed"].includes(row.status),
    );
  if (
    /\b(visa|permit|permis)\b/.test(query) &&
    /\b(pending|missing|waiting|attente|attendent|manquant|manquants)\b/.test(
      query,
    )
  )
    rows = rows.filter((row) =>
      /\b(permit|permis)\b/.test(query)
        ? row.permitStatus === "pending"
        : row.visaStatus === "pending",
    );
  const labels = statusLabels[language];
  const context = { registrationIds: rows.map((row) => row.id) };
  const chips = en
    ? [
        "Who are our active Umrah clients?",
        "Which Umrah clients have a pending visa?",
        "Which Umrah clients have a pending permit?",
      ]
    : [
        "Qui sont nos clients Omra actifs ?",
        "Quels clients Omra attendent leur visa ?",
        "Quels clients Omra attendent leur permis ?",
      ];
  if (!rows.length)
    return {
      text: all.length
        ? en
          ? "No Umrah dossier matches this request."
          : "Aucun dossier Omra ne correspond à cette demande."
        : en
          ? "No Umrah clients have been registered in this workspace yet."
          : "Aucun client n’est encore inscrit à l’Omra dans cet espace.",
      bullets: [],
      chips,
      context,
      links: [
        {
          href: "/umrah",
          label: en
            ? "Open agency Umrah dossiers"
            : "Ouvrir les dossiers Omra de l’agence",
        },
      ],
    };
  // Return each matching dossier, including completed/cancelled ones unless explicitly filtered.
  const shown = rows
    .slice()
    .sort(
      (a, b) =>
        a.departureDate.localeCompare(b.departureDate) ||
        a.reference.localeCompare(b.reference),
    )
    .slice(0, 20);
  return {
    text: en
      ? `${rows.length} Umrah dossier(s) for ${new Set(rows.map((row) => row.clientId)).size} client(s). ${rows.length > 20 ? "Showing the first 20; narrow by client name or status." : ""}`
      : `${rows.length} dossier(s) Omra pour ${new Set(rows.map((row) => row.clientId)).size} client(s). ${rows.length > 20 ? "Les 20 premiers sont affichés ; précisez un nom ou un statut." : ""}`,
    bullets: shown.map((row) => {
      const client = db.clients.find((c) => c.id === row.clientId);
      const name = client
        ? `${client.firstName} ${client.lastName}`
        : en
          ? "Client record missing"
          : "Fiche client manquante";
      const booking = row.bookingId
        ? db.bookings.find((b) => b.id === row.bookingId)
        : null;
      const financial =
        /\b(payment|payments|paid|balance|owe|paiement|paiements|paye|regle|solde)\b/.test(
          query,
        );
      const payment = financial
        ? booking
          ? ` · ${en ? "Paid" : "Réglé"}: ${formatMoney(booking.paid)} · ${en ? "Remaining" : "Restant"}: ${formatMoney(Math.max(0, booking.total - booking.paid))}`
          : ` · ${en ? "No financial booking linked" : "Aucune réservation financière liée"}`
        : "";
      return `${name} · ${row.reference} · ${row.packageName} · ${en ? "Status" : "Statut"}: ${labels[row.status]} · Visa: ${labels[row.visaStatus]} · ${en ? "Nusuk permit" : "Permis Nusuk"}: ${labels[row.permitStatus]} · ${formatDate(row.departureDate)} → ${formatDate(row.returnDate)}${payment}`;
    }),
    chips,
    context,
    links: [
      {
        href: "/umrah",
        label: en
          ? "Open agency Umrah dossiers"
          : "Ouvrir les dossiers Omra de l’agence",
      },
      ...Array.from(new Set(shown.map((row) => row.clientId)))
        .filter((id) => db.clients.some((client) => client.id === id))
        .slice(0, 5)
        .map((id) => ({
          href: `/clients/${id}`,
          label: en
            ? "Open client: " + db.clients.find((c) => c.id === id)!.firstName
            : "Ouvrir le client : " +
              db.clients.find((c) => c.id === id)!.firstName,
        })),
    ],
  };
}
