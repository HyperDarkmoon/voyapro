import Link from "next/link";
import { Icon } from "@/components/icons";
import { Logo } from "@/components/app-shell";
import { RetryButton } from "./retry";

export const metadata = { title: "Hors ligne" };

export default function OfflinePage() {
  return (
    <div className="flex min-h-[70dvh] flex-col items-center justify-center py-10 text-center">
      <div className="cover-sea mb-6 grid size-16 place-items-center rounded-3xl shadow-lg">
        <Icon name="wifi-off" size={28} className="text-white" />
      </div>
      <p className="text-[11px] font-semibold tracking-[0.18em] text-muted uppercase">Mode hors ligne</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-[-0.03em] text-ink">Vous êtes déconnecté</h1>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted">
        Cette page n’a pas encore été mise en cache. Vos réservations et vos données restent accessibles depuis les
        pages déjà visitées.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
        <RetryButton />
        <Link
          href="/"
          className="inline-flex h-11 items-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-ink ring-1 ring-line"
        >
          <Icon name="home" size={17} />
          Tableau de bord
        </Link>
      </div>
      <div className="mt-10 opacity-60">
        <Logo />
      </div>
    </div>
  );
}
