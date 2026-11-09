"use client";
import { t } from "@/lib/locale";
import { useLanguage } from "@/components/language";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { PortalHome } from "@/features/portals/portal-home";
import { DashboardView } from "@/features/dashboard";
import { ReservationsView } from "@/features/bookings/reservations-view";
import { BookingFormView } from "@/features/bookings/booking-form";
import { BookingDetailView } from "@/features/bookings/booking-detail";
import { BookingEditView } from "@/features/bookings/booking-edit";
import { ClientsView } from "@/features/clients/clients-view";
import { ClientForm } from "@/features/clients/client-form";
import { ClientDetailView } from "@/features/clients/client-detail";
import { HotelsView } from "@/features/hotels/hotels-view";
import { HotelForm } from "@/features/hotels/hotel-form";
import { HotelDetailView } from "@/features/hotels/hotel-detail";
import { AgenciesView } from "@/features/agencies/agencies-view";
import { AgencyForm } from "@/features/agencies/agency-form";
import { AgencyDetailView } from "@/features/agencies/agency-detail";
import { FinanceView } from "@/features/finance/finance-view";
import { InvoiceDetailView } from "@/features/finance/invoice-detail";
import { AssistantView } from "@/features/assistant/assistant-view";
import { UmrahView } from "@/features/umrah/umrah-view";
import { SettingsView } from "@/features/settings/settings-view";
import { AuthForm } from "@/components/auth-form";
import { PageSkeleton } from "@/components/ui";

const subscribe = () => () => {};

/** Bundled in one precached document, so even previously unseen record URLs work. */
export function OfflineWorkspace() {
  useLanguage();
  const path = useSyncExternalStore(
    subscribe,
    () => window.location.pathname,
    () => "",
  );
  if (!path) return <PageSkeleton />;
  const [, area, rawId, action] = path.split("/");
  const id = decodeURIComponent(rawId ?? "");
  switch (area) {
    case "":
    case "offline-app":
      return <DashboardView />;
    case "guide":
    case "client":
    case "pilgrim":
      return <PortalHome portal={area} />;
    case "business":
      return <PortalHome portal="partnerships" />;
    case "reservations":
      return !id ? (
        <ReservationsView />
      ) : id === "new" ? (
        <BookingFormView />
      ) : action === "edit" ? (
        <BookingEditView id={id} />
      ) : (
        <BookingDetailView id={id} />
      );
    case "clients":
      return !id ? (
        <ClientsView />
      ) : id === "new" ? (
        <ClientForm />
      ) : (
        <ClientDetailView id={id} />
      );
    case "hotels":
      return !id ? (
        <HotelsView />
      ) : id === "new" ? (
        <HotelForm />
      ) : (
        <HotelDetailView id={id} />
      );
    case "agencies":
      return !id ? (
        <AgenciesView />
      ) : id === "new" ? (
        <AgencyForm />
      ) : (
        <AgencyDetailView id={id} />
      );
    case "finance":
      return id === "invoices" && action ? (
        <InvoiceDetailView id={decodeURIComponent(action)} />
      ) : (
        <FinanceView />
      );
    case "assistant":
      return <AssistantView />;
    case "umrah":
      return <UmrahView />;
    case "settings":
      return <SettingsView />;
    case "login":
    case "register":
      return <AuthForm mode={area} />;
    default:
      return (
        <p>
          {t("Page introuvable.")}
          <Link href="/">{t("Revenir au tableau de bord")}</Link>
        </p>
      );
  }
}
