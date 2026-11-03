"use client";

import { t } from "@/lib/locale";
import { useLanguage } from "@/components/language";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  Badge,
  Button,
  Card,
  Field,
  Input,
  Money,
  Select,
  Sheet,
  Textarea,
  asRoute,
  useToast,
} from "@/components/ui";
import { Icon } from "@/components/icons";
import { FinanceCharts } from "./finance-charts";
import { financeSummary, auditDatabase, csvDocument } from "@/lib/finance";
import { clientName } from "@/lib/domain";
import { addDays, formatDate, formatMoney, toISODate } from "@/lib/format";
import {
  deleteExpense,
  generateInvoice,
  saveExpense,
  useDatabase,
} from "@/lib/store";
import type { Expense } from "@/lib/types";

export function FinanceInsights({
  onCollect,
}: {
  onCollect: (id: string) => void;
}) {
  useLanguage();
  const db = useDatabase(),
    toast = useToast();
  const today = toISODate(new Date());
  const [from, setFrom] = useState(`${today.slice(0, 7)}-01`),
    [to, setTo] = useState(today);
  const [section, setSection] = useState<"overview" | "expenses">("overview");
  const [expense, setExpense] = useState<Expense | null | undefined>(undefined);
  const invalid = !from || !to || from > to;
  const data = financeSummary(db, from, to);
  const issues = useMemo(() => auditDatabase(db), [db]);
  function download(kind: "payments" | "invoices" | "expenses") {
    const headings =
      kind === "payments"
        ? ["Référence", "Date", "Réservation", "Statut", "Mode", "Montant TND"]
        : kind === "expenses"
          ? ["Libellé", "Date", "Catégorie", "Fournisseur", "Montant TND"]
          : [
              "Facture",
              "Date",
              "Échéance",
              "Total TND",
              "Payé TND",
              "Taxes TND",
              "Statut",
            ];
    const rows =
      kind === "payments"
        ? data.payments.map((row) => [
            row.reference,
            row.paidAt,
            db.bookings.find((b) => b.id === row.bookingId)?.reference ?? "",
            row.status,
            row.method,
            row.status === "refunded" ? -row.amount : row.amount,
          ])
        : kind === "expenses"
          ? data.expenses.map((row) => [
              row.label,
              row.date,
              row.category,
              row.supplier,
              row.amount,
            ])
          : db.invoices
              .filter((row) => row.issuedAt >= from && row.issuedAt <= to)
              .map((row) => [
                row.number,
                row.issuedAt,
                row.dueAt,
                row.total,
                row.paid,
                row.taxes,
                row.status,
              ]);
    const url = URL.createObjectURL(
      new Blob([csvDocument([headings.map((value) => t(value)), ...rows])], {
        type: "text/csv;charset=utf-8",
      }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `voyapro-${kind}-${from}-${to}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <section className="space-y-4" aria-label={t("Synthèse financière")}>
      <Card className="p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">
              {t("Votre activité financière")}
            </h2>
            <p className="mt-1 text-xs leading-6 text-muted">
              {t(
                "Flux datés du journal des paiements et des dépenses. Les soldes clients restent les soldes actuels.",
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <Field label={t("Du")}>
              <Input
                aria-label={t("Début de période")}
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
              />
            </Field>
            <Field label={t("Au")}>
              <Input
                aria-label={t("Fin de période")}
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
              />
            </Field>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setFrom(toISODate(addDays(new Date(), -29)));
                setTo(today);
              }}
            >
              {t("30 jours")}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                const now = new Date();
                setFrom(
                  toISODate(new Date(now.getFullYear(), now.getMonth() - 5, 1)),
                );
                setTo(today);
              }}
            >
              {t("6 mois")}
            </Button>
          </div>
        </div>
        {t(
          invalid && (
            <p role="alert" className="mt-3 text-xs text-red-600">
              {t("Choisissez une période valide.")}
            </p>
          ),
        )}
      </Card>
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        {[
          [
            "Encaissements bruts",
            data.collected,
            "Paiements confirmés de la période",
          ],
          [
            "Remboursements",
            data.refunded,
            "Sorties enregistrées de la période",
          ],
          ["Net encaissé", data.net, "Encaissements moins remboursements"],
          ["Dépenses réglées", data.spent, "Dépenses saisies dans la période"],
          [
            "Flux après dépenses",
            data.afterExpenses,
            "Flux de trésorerie, pas un bénéfice comptable",
          ],
          [
            "Taxes facturées",
            data.vat,
            "Taxes stockées des factures non annulées de la période",
          ],
          [
            "Crédit agence enregistré",
            data.agencyCredit,
            "Règlement non monétaire, exclu des encaissements",
          ],
          [
            "Total facturé",
            data.invoiced,
            "Factures émises de la période, hors brouillons et annulations",
          ],
        ].map(([label, value, hint]) => (
          <Card key={String(label)} className="min-w-0 p-4">
            <p className="text-[11px] text-muted">{t(label)}</p>
            <Money
              value={Number(value)}
              className="mt-2 block break-words text-xl font-semibold tracking-tight"
            />
            <p className="mt-1 text-[10px] leading-5 text-muted">{t(hint)}</p>
          </Card>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex rounded-xl border border-line bg-white p-1">
          <Button
            size="sm"
            variant={section === "overview" ? "primary" : "ghost"}
            onClick={() => setSection("overview")}
          >
            {t("Recouvrement & tendances")}
          </Button>
          <Button
            size="sm"
            variant={section === "expenses" ? "primary" : "ghost"}
            onClick={() => setSection("expenses")}
          >
            {t("Dépenses")}
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            icon="download"
            variant="outline"
            disabled={invalid}
            onClick={() => download("payments")}
          >
            {t("Paiements CSV")}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={invalid}
            onClick={() =>
              download(section === "expenses" ? "expenses" : "invoices")
            }
          >
            {t(section === "expenses" ? "Dépenses CSV" : "Factures CSV")}
          </Button>
          <Button
            size="sm"
            icon="plus"
            onClick={() => {
              setExpense(null);
              setSection("expenses");
            }}
          >
            {t("Ajouter une dépense")}
          </Button>
        </div>
      </div>
      {t(
        section === "overview" ? (
          <>
            <FinanceCharts db={db} from={from} to={to} />

            <Card className="p-4">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold">{t("Dossiers à recouvrer")}</h3>
                <Badge>{t(data.openInvoices.length)}</Badge>
              </div>
              <div className="mt-3 divide-y divide-line">
                {data.openInvoices
                  .slice()
                  .sort((a, b) => a.dueAt.localeCompare(b.dueAt))
                  .slice(0, 8)
                  .map((invoice) => (
                    <div
                      key={invoice.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3"
                    >
                      <Link
                        href={asRoute(`/finance/invoices/${invoice.id}`)}
                        className="min-w-0 text-xs"
                      >
                        <span className="block font-semibold">
                          {invoice.number} ·{" "}
                          {clientName(
                            db.clients.find(
                              (row) => row.id === invoice.clientId,
                            ),
                          )}
                        </span>
                        <span className="mt-1 block text-muted">
                          {t("Échéance ")}
                          {formatDate(invoice.dueAt)}
                        </span>
                      </Link>
                      <div className="flex items-center gap-3">
                        <Money
                          value={Math.max(0, invoice.total - invoice.paid)}
                          className="text-sm font-semibold"
                        />
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => onCollect(invoice.bookingId)}
                        >
                          {t("Encaisser")}
                        </Button>
                      </div>
                    </div>
                  ))}
                {t(
                  !data.openInvoices.length && (
                    <p className="py-4 text-xs text-muted">
                      {t("Aucune facture à recouvrer.")}
                    </p>
                  ),
                )}
              </div>
            </Card>
            {t(
              !!data.unbilled.length && (
                <Card className="p-4">
                  <h3 className="font-semibold">{t("Séjours sans facture")}</h3>
                  <p className="mt-1 text-xs leading-6 text-muted">
                    {t(data.unbilled.length)}
                    {t(
                      " réservation(s) active(s) sans facture non annulée. Aucune créance n’est comptée deux fois.",
                    )}
                  </p>
                  <div className="mt-3 space-y-2">
                    {data.unbilled.slice(0, 5).map((booking) => (
                      <div
                        key={booking.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-canvas p-3"
                      >
                        <Link
                          className="text-xs font-semibold"
                          href={asRoute(`/reservations/${booking.id}`)}
                        >
                          {booking.reference}
                        </Link>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            const result = generateInvoice(booking.id);
                            toast(
                              result.ok ? "Facture créée." : result.error,
                              result.ok ? "success" : "danger",
                            );
                          }}
                        >
                          {t("Créer la facture")}
                        </Button>
                      </div>
                    ))}
                  </div>
                </Card>
              ),
            )}
          </>
        ) : (
          <Card className="p-4">
            <div className="flex justify-between">
              <h3 className="font-semibold">{t("Dépenses de la période")}</h3>
              <Badge>{t(data.expenses.length)}</Badge>
            </div>
            <div className="mt-4 divide-y divide-line">
              {data.expenses
                .slice()
                .sort((a, b) => b.date.localeCompare(a.date))
                .map((row) => (
                  <div
                    key={row.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div>
                      <p className="text-sm font-semibold">{t(row.label)}</p>
                      <p className="mt-1 text-[11px] text-muted">
                        {formatDate(row.date)} ·{" "}
                        {t(row.supplier || "Sans fournisseur")}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <Money value={row.amount} />
                      <button
                        type="button"
                        aria-label={t("Modifier la dépense")}
                        onClick={() => setExpense(row)}
                        className="p-2 text-brand-700"
                      >
                        <Icon name="edit" size={16} />
                      </button>
                      <button
                        type="button"
                        aria-label={t("Supprimer la dépense")}
                        onClick={() => {
                          if (window.confirm(t("Supprimer cette dépense ?")))
                            deleteExpense(row.id);
                        }}
                        className="p-2 text-red-600"
                      >
                        <Icon name="trash" size={16} />
                      </button>
                    </div>
                  </div>
                ))}
              {t(
                !data.expenses.length && (
                  <p className="py-5 text-xs text-muted">
                    {t("Aucune dépense enregistrée sur cette période.")}
                  </p>
                ),
              )}
            </div>
          </Card>
        ),
      )}
      {t(
        !!issues.length && (
          <details className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
            <summary className="cursor-pointer text-xs font-semibold text-amber-900">
              {t("Qualité des données : ")}
              {t(issues.length)}
              {t(" point(s) à vérifier")}
            </summary>
            <p className="mt-2 text-xs leading-6 text-amber-900">
              {t(
                "Ces écarts sont signalés sans modifier vos données historiques.",
              )}
            </p>
            <ul className="mt-2 space-y-1 text-[11px] text-amber-900">
              {issues.slice(0, 20).map((issue, i) => (
                <li key={i}>
                  {t(issue.area)} · {t(issue.id)} · {t(issue.message)}
                </li>
              ))}
            </ul>
          </details>
        ),
      )}
      {t(
        expense !== undefined && (
          <ExpenseForm
            key={expense?.id ?? "new"}
            expense={expense}
            onClose={() => setExpense(undefined)}
          />
        ),
      )}
    </section>
  );
}
function ExpenseForm({
  expense,
  onClose,
}: {
  expense: Expense | null;
  onClose: () => void;
}) {
  useLanguage();
  const toast = useToast();
  const [label, setLabel] = useState(expense?.label ?? "");
  const [amount, setAmount] = useState(String(expense?.amount ?? ""));
  const [date, setDate] = useState(expense?.date ?? toISODate(new Date()));
  const [category, setCategory] = useState<Expense["category"]>(
    expense?.category ?? "operations",
  );
  const [supplier, setSupplier] = useState(expense?.supplier ?? "");
  const [notes, setNotes] = useState(expense?.notes ?? "");
  function submit(event: FormEvent) {
    event.preventDefault();
    const result = saveExpense(
      { label, amount: Number(amount), date, category, supplier, notes },
      expense?.id,
    );
    if (!result.ok) {
      toast(result.error, "danger");
      return;
    }
    toast("Dépense enregistrée.");
    onClose();
  }
  return (
    <Sheet
      open
      onClose={onClose}
      title={expense ? "Modifier la dépense" : "Ajouter une dépense"}
      description={t(
        "Montant réglé en TND, enregistré sur cet appareil puis synchronisé.",
      )}
    >
      <form onSubmit={submit} className="space-y-4">
        <Field label={t("Libellé")}>
          <Input
            required
            maxLength={200}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("Montant TND")}>
            <Input
              required
              type="number"
              min="0.001"
              step="0.001"
              max="1000000000"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </Field>
          <Field label={t("Date de règlement")}>
            <Input
              required
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </Field>
        </div>
        <Field label={t("Catégorie")}>
          <Select
            value={category}
            onChange={(e) => setCategory(e.target.value as Expense["category"])}
          >
            <option value="hotel">{t("Hébergement")}</option>
            <option value="transport">{t("Transport")}</option>
            <option value="supplier">{t("Fournisseur")}</option>
            <option value="operations">{t("Fonctionnement")}</option>
            <option value="other">{t("Autre")}</option>
          </Select>
        </Field>
        <Field label={t("Fournisseur")}>
          <Input
            maxLength={200}
            value={supplier}
            onChange={(e) => setSupplier(e.target.value)}
          />
        </Field>
        <Field label={t("Notes")}>
          <Textarea
            maxLength={5000}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </Field>
        <Button type="submit" icon="check">
          {t("Enregistrer")}
        </Button>
      </form>
    </Sheet>
  );
}
