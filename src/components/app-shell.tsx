"use client";

import { LanguageSwitcher } from "./language";
import { NotificationBell } from "./notification-bell";
import { t } from "@/lib/locale";
import { useLanguage } from "@/components/language";

import Link from "next/link";
import type { Route } from "next";
import { usePathname, useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { Icon, type IconName } from "./icons";
import { Avatar, Sheet, asRoute, cn, useToast } from "./ui";
import { Bootstrap, OfflineBanner, SyncChip } from "./pwa";
import { useAuth } from "./auth-provider";
import { RoleGate } from "./role-gate";
import { canAccessPage, roleHome } from "@/lib/access";
import { AUTH_ROLE_LABELS, type AuthUser, type AuthRole } from "@/lib/auth";
import { APP_TAGLINE, GUEST_PROFILE } from "@/lib/config";

interface NavItem {
  href: Route;
  label: string;
  icon: IconName;
  description?: string;
}

interface NavSection {
  label: string;
  items: NavItem[];
}

const WORKSPACE_NAV: NavSection[] = [
  {
    label: "Pilotage",
    items: [
      { href: "/", label: "Accueil", icon: "home", description: "Vue d’ensemble" },
      {
        href: "/reservations",
        label: "Réservations",
        icon: "calendar",
        description: "Séjours & options",
      },
      {
        href: "/hotels",
        label: "Hôtels",
        icon: "building",
        description: "Tarifs & disponibilités",
      },
      {
        href: "/clients",
        label: "Clients",
        icon: "users",
        description: "Fiches & historique",
      },
    ],
  },
  {
    label: "Business",
    items: [
      {
        href: "/agencies",
        label: "Agences",
        icon: "compass",
        description: "Partenaires B2B",
      },
      {
        href: "/finance",
        label: "Finances",
        icon: "wallet",
        description: "Paiements & factures",
      },
      {
        href: "/umrah",
        label: "Omra",
        icon: "moon",
        description: "Préparation & rites",
      },
    ],
  },
  {
    label: "Outils",
    items: [
      {
        href: "/assistant",
        label: "Copilote IA",
        icon: "sparkles",
        description: "Analyses & prévisions",
      },
      {
        href: "/settings",
        label: "Réglages",
        icon: "settings",
        description: "PWA & données",
      },
    ],
  },
];

const ADMIN_NAV: NavSection = {
  label: "Administration",
  items: [
    {
      href: asRoute("/settings/portals"),
      label: "Portails & affectations",
      icon: "compass",
      description: "Départs et rôles",
    },
    {
      href: asRoute("/chat"),
      label: "Messages",
      icon: "send",
      description: "Discussions",
    },
    {
      href: asRoute("/settings/accounts"),
      label: "Comptes & rôles",
      icon: "users",
      description: "Accès et permissions",
    },
  ],
};

const PORTAL_NAV: Record<
  "guide" | "pilgrim" | "client" | "partnerships",
  NavSection
> = {
  guide: {
    label: "Accompagnement",
    items: [
      {
        href: asRoute("/guide"),
        label: "Tableau de bord",
        icon: "home",
        description: "Vos groupes",
      },
      {
        href: asRoute("/chat"),
        label: "Messages",
        icon: "send",
        description: "Pèlerins et groupe",
      },
      {
        href: asRoute("/guide/verify"),
        label: "Badges",
        icon: "shield",
        description: "Vérifier un QR",
      },
    ],
  },
  pilgrim: {
    label: "Mon Omra",
    items: [
      {
        href: asRoute("/pilgrim"),
        label: "Tableau de bord",
        icon: "home",
        description: "Votre voyage",
      },
      {
        href: asRoute("/pilgrim/checklist"),
        label: "Checklist",
        icon: "check-circle",
        description: "Votre préparation",
      },
      {
        href: asRoute("/pilgrim/badge"),
        label: "Badge",
        icon: "shield",
        description: "QR code signé",
      },
      {
        href: asRoute("/pilgrim/guide"),
        label: "Accompagnateur",
        icon: "compass",
        description: "Votre contact",
      },
      {
        href: asRoute("/chat"),
        label: "Messages",
        icon: "send",
        description: "Groupe et guide",
      },
      {
        href: asRoute("/pilgrim/profile"),
        label: "Profil",
        icon: "user",
        description: "Vos informations",
      },
    ],
  },
  client: {
    label: "Mes voyages",
    items: [
      {
        href: asRoute("/client"),
        label: "Tableau de bord",
        icon: "home",
        description: "Vos séjours",
      },
      {
        href: asRoute("/client/profile"),
        label: "Profil",
        icon: "user",
        description: "Vos informations",
      },
      {
        href: asRoute("/client/reserve"),
        label: "Hôtels",
        icon: "building",
        description: "Réserver un séjour",
      },
      {
        href: asRoute("/client/umrah"),
        label: "Omra",
        icon: "moon",
        description: "Demander une Omra",
      },
    ],
  },
  partnerships: {
    label: "Espace partenaire",
    items: [
      {
        href: asRoute("/business"),
        label: "Tableau de bord",
        icon: "home",
        description: "Votre agence",
      },
      {
        href: asRoute("/business/commissions"),
        label: "Commissions",
        icon: "coins",
        description: "Relevés et règlements",
      },
    ],
  },
};

function navSections(role?: AuthRole | AuthRole[]): NavSection[] {
  const roles = (Array.isArray(role) ? (role.length ? role : (["operations"] as AuthRole[])) : role ? [role] : (["operations"] as AuthRole[])) as AuthRole[];
  const portalRoles = roles.filter((item): item is "guide" | "pilgrim" | "client" | "partnerships" =>
    ["guide", "pilgrim", "client", "partnerships"].includes(item),
  );
  if (portalRoles.length && !roles.includes("admin") && !roles.includes("operations") && !roles.includes("finance")) {
    return portalRoles.map((item) => PORTAL_NAV[item]);
  }
  const sections = WORKSPACE_NAV.map((section) => ({
    ...section,
    items: section.items.filter((item) => canAccessPage(roles, item.href)),
  })).filter((section) => section.items.length > 0);
  if (roles.includes("admin")) sections.push(ADMIN_NAV);
  for (const portalRole of portalRoles) {
    const portal = PORTAL_NAV[portalRole];
    if (portal && !sections.some((section) => section.label === portal.label)) sections.push(portal);
  }
  return sections;
}

function navForRole(role?: AuthRole | AuthRole[]) {
  return navSections(role).flatMap((section) => section.items);
}

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/* ------------------------------------------------------------------ */
/* Sidebar collapse state (persisted, cross-tab, hydration-safe)       */
/* ------------------------------------------------------------------ */

const SIDEBAR_KEY = "voyapro.sidebar.collapsed.v1";
const SIDEBAR_EVENT = "voyapro:sidebar";
const SIDEBAR_SERVER_SNAPSHOT = () => false;

let sidebarFallback = false;

function subscribeSidebar(listener: () => void): () => void {
  window.addEventListener("storage", listener);
  window.addEventListener(SIDEBAR_EVENT, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(SIDEBAR_EVENT, listener);
  };
}

function readSidebarSnapshot(): boolean {
  try {
    const raw = window.localStorage.getItem(SIDEBAR_KEY);
    return raw === null ? sidebarFallback : raw === "1";
  } catch {
    return sidebarFallback;
  }
}

function writeSidebarCollapsed(collapsed: boolean): void {
  sidebarFallback = collapsed;
  try {
    window.localStorage.setItem(SIDEBAR_KEY, collapsed ? "1" : "0");
  } catch {
    // Storage disabled: the panel state stays in memory for this session.
  }
  window.dispatchEvent(new Event(SIDEBAR_EVENT));
}

export function Logo({ compact = false }: { compact?: boolean }) {
  useLanguage();
  return (
    <span className="flex items-center gap-2.5">
      <span className="cover-sea relative grid size-9 shrink-0 place-items-center rounded-[13px] shadow-sm">
        <span className="relative -mt-0.5 text-[19px] leading-none font-bold tracking-[-0.08em] text-white">
          V
        </span>
        <span className="absolute right-1.5 bottom-1.5 size-1.5 rounded-full bg-sun ring-2 ring-brand-900/20" />
      </span>
      {t(
        !compact && (
          <span className="leading-none">
            <span className="block text-[17px] font-semibold tracking-[-0.04em] text-ink">
              {t("Voya")}
              <span className="text-brand-600">{t("Pro")}</span>
            </span>
            <span className="mt-0.5 block text-[9px] font-medium tracking-[0.14em] text-muted uppercase">
              {t(APP_TAGLINE)}
            </span>
          </span>
        ),
      )}
    </span>
  );
}

function NavLink({
  item,
  pathname,
  onNavigate,
  variant = "sidebar",
  collapsed = false,
}: {
  item: NavItem;
  pathname: string;
  onNavigate?: () => void;
  variant?: "sidebar" | "mobile";
  collapsed?: boolean;
}) {
  useLanguage();
  const active = isActive(pathname, item.href);
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      aria-label={collapsed ? t(item.label) : undefined}
      title={collapsed ? t(item.label) : undefined}
      className={cn(
        "group flex items-center rounded-xl transition",
        collapsed
          ? "justify-center px-2 py-2"
          : variant === "sidebar"
            ? "gap-3 px-3 py-2.5 text-[13.5px] font-medium"
            : "gap-3 px-3 py-2.5 text-[13px]",
        active
          ? "bg-brand-50 text-brand-800"
          : "text-ink-soft hover:bg-ink/[0.035] hover:text-ink",
      )}
    >
      <span
        className={cn(
          "grid size-8 shrink-0 place-items-center rounded-lg transition",
          active
            ? "bg-white text-brand-700 shadow-sm"
            : "text-muted group-hover:text-ink-soft",
        )}
      >
        <Icon name={item.icon} size={17} />
      </span>
      {t(
        !collapsed && (
          <span className="min-w-0 flex-1">
            <span className="block truncate">{t(item.label)}</span>
            {t(
              item.description && variant === "sidebar" && (
                <span
                  className={cn(
                    "mt-0.5 block truncate text-[10.5px] font-normal",
                    active ? "text-brand-600" : "text-muted/80",
                  )}
                >
                  {t(item.description)}
                </span>
              ),
            )}
          </span>
        ),
      )}
      {t(
        !collapsed &&
          active && (
            <span className="size-1.5 shrink-0 rounded-full bg-brand-500" />
          ),
      )}
    </Link>
  );
}

function LogoutButton({
  onDone,
  compact = false,
}: {
  onDone?: () => void;
  compact?: boolean;
}) {
  useLanguage();
  const { logout } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function handleLogout() {
    setPending(true);
    try {
      await logout();
      onDone?.();
      toast("Vous êtes déconnecté.");
      router.replace("/");
    } catch (cause) {
      toast(
        cause instanceof Error ? cause.message : "Déconnexion impossible.",
        "danger",
      );
    } finally {
      setPending(false);
    }
  }

  if (compact) {
    return (
      <button
        type="button"
        onClick={handleLogout}
        disabled={pending}
        aria-label={t("Se déconnecter")}
        title={t("Se déconnecter")}
        className="grid size-8 shrink-0 place-items-center rounded-lg text-muted ring-1 ring-line transition hover:bg-white hover:text-ink disabled:opacity-50"
      >
        <Icon name="logout" size={14} />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleLogout}
      disabled={pending}
      className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg bg-white px-2.5 text-[11px] font-semibold text-ink-soft ring-1 ring-line transition hover:text-ink disabled:opacity-50"
    >
      <Icon name="logout" size={12} />
      {t(pending ? "Déconnexion…" : "Se déconnecter")}
    </button>
  );
}

function Sidebar({
  pathname,
  user,
  collapsed,
  onToggle,
}: {
  pathname: string;
  user: AuthUser | null;
  collapsed: boolean;
  onToggle: () => void;
}) {
  useLanguage();
  const displayName = user?.name ?? "Se connecter";
  const displayRole = user
    ? AUTH_ROLE_LABELS[user.role]
    : "Mode local · sans compte";
  const accountHref = !user
    ? "/login"
    : user.role === "pilgrim"
      ? "/pilgrim/profile"
      : user.role === "client"
        ? "/client/profile"
        : canAccessPage(user.roles ?? user.role, "/settings")
          ? "/settings"
          : roleHome(user?.roles ?? user?.role);
  const homeHref = user ? roleHome(user?.roles ?? user?.role) : "/";
  const sections = navSections(user?.roles ?? user?.role);
  const toggleLabel = collapsed
    ? "Développer le panneau"
    : "Réduire le panneau";

  return (
    <aside
      className={cn(
        "sidebar-scroll no-print fixed inset-y-0 left-0 z-30 hidden flex-col overflow-y-auto overscroll-contain border-r border-line bg-white/70 py-5 backdrop-blur-xl transition-[width] duration-300 lg:flex",
        collapsed ? "w-[76px] px-2" : "w-[264px] px-3.5",
      )}
    >
      <div
        className={cn(
          "flex items-center gap-2",
          collapsed ? "flex-col" : "px-1",
        )}
      >
        <Link
          href={asRoute(homeHref)}
          aria-label={t("VoyaPro — Accueil")}
          className={cn(collapsed && "mx-auto")}
        >
          <Logo compact={collapsed} />
        </Link>
        <button
          type="button"
          onClick={onToggle}
          aria-label={t(toggleLabel)}
          aria-expanded={!collapsed}
          title={t(toggleLabel)}
          className={cn(
            "grid size-8 shrink-0 place-items-center rounded-lg text-muted ring-1 ring-line transition hover:bg-white hover:text-ink",
            collapsed ? "mx-auto" : "ml-auto",
          )}
        >
          <Icon
            name={collapsed ? "chevron-right" : "chevron-left"}
            size={15}
          />
        </button>
      </div>

      {sections.map((section, index) => (
        <div key={section.label}>
          {t(collapsed ? (
            <div className={cn("h-px bg-line/80", index === 0 ? "mt-6" : "mt-5")} />
          ) : (
            <div
              className={cn(
                "px-3 text-[10px] font-semibold tracking-[0.16em] text-muted uppercase",
                index === 0 ? "mt-7" : "mt-5",
              )}
            >
              {t(section.label)}
            </div>
          ))}
          <nav className={cn("space-y-0.5", collapsed ? "mt-3" : "mt-2")}>
            {section.items.map((item) => (
              <NavLink
                key={item.href}
                item={item}
                pathname={pathname}
                collapsed={collapsed}
              />
            ))}
          </nav>
        </div>
      ))}

      {t(!collapsed && canAccessPage(user?.role, "/assistant") && (
        <div className="mt-5 rounded-2xl bg-gradient-to-br from-brand-800 to-brand-950 p-3.5 text-white">
          <div className="flex items-center gap-2">
            <Icon name="sparkles" size={15} className="text-sun" />
            <p className="text-[12px] font-semibold">{t("Copilote local")}</p>
          </div>
          <p className="mt-1 text-[10.5px] leading-relaxed text-white/65">
            {t(
              "Prévisions et recommandations calculées sur votre appareil, même hors ligne.",
            )}
          </p>
          <Link
            href="/assistant"
            className="mt-2.5 inline-flex h-7 items-center gap-1 rounded-lg bg-white/12 px-2.5 text-[10.5px] font-semibold text-white ring-1 ring-white/15 transition hover:bg-white/20"
          >
            {t("Ouvrir l’assistant")}
            <Icon name="arrow-right" size={11} />
          </Link>
        </div>
      ))}

      <div
        className={cn(
          "mt-auto space-y-2 pt-4",
          collapsed && "flex flex-col items-center",
        )}
      >
        <div
          className={cn("flex items-center gap-1.5", collapsed && "flex-col")}
        >
          <Link
            href={asRoute(accountHref)}
            aria-label={collapsed ? t(displayName) : undefined}
            title={collapsed ? t(displayName) : undefined}
            className={cn(
              "flex items-center gap-2.5 rounded-xl px-2 py-2 transition hover:bg-ink/[0.03]",
              collapsed ? "justify-center" : "min-w-0 flex-1",
            )}
          >
            <Avatar
              photo={user?.avatar}
              name={user?.name ?? GUEST_PROFILE.name}
              tone={0}
              size="sm"
            />
            {t(
              !collapsed && (
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12px] font-semibold text-ink">
                    {t(displayName)}
                  </span>
                  <span className="block truncate text-[10px] text-muted">
                    {t(displayRole)}
                  </span>
                </span>
              ),
            )}
            {t(
              !collapsed && (
                <Icon
                  name={
                    user
                      ? user.role === "pilgrim" || user.role === "client"
                        ? "user"
                        : "settings"
                      : "logout"
                  }
                  size={15}
                  className="text-muted"
                />
              ),
            )}
          </Link>
          {t(user && <LogoutButton compact />)}
        </div>
        {t(!collapsed && (
          <div className="flex items-center justify-between px-2">
            <SyncChip />
            <span className="text-[9.5px] text-muted">
              {t("v0.3 · comptes")}
            </span>
          </div>
        ))}
      </div>
    </aside>
  );
}

function MobileHeader({
  onOpenMore,
  user,
}: {
  onOpenMore: () => void;
  user: AuthUser | null;
}) {
  useLanguage();
  return (
    <header className="app-header glass no-print safe-top sticky top-0 z-30 border-b border-line/70">
      <div className="flex h-14 items-center justify-between gap-3 px-4">
        <Link
          href={asRoute(user ? roleHome(user?.roles ?? user?.role) : "/")}
          aria-label={t("VoyaPro — Accueil")}
          className="lg:hidden"
        >
          <Logo />
        </Link>
        <div className="ml-auto flex items-center gap-2">
          <span className="hidden sm:block">
            <SyncChip />
          </span>
          <LanguageSwitcher />
          <NotificationBell />
          <button
            type="button"
            onClick={onOpenMore}
            aria-label={t("Ouvrir le menu")}
            className="grid size-9 place-items-center rounded-full bg-white text-ink-soft ring-1 ring-line transition active:scale-95"
          >
            <Avatar
              photo={user?.avatar}
              name={user?.name ?? GUEST_PROFILE.name}
              tone={0}
              size="sm"
              className="size-9"
            />
          </button>
        </div>
      </div>
    </header>
  );
}

function BottomNav({
  nav,
  pathname,
  onOpenMore,
}: {
  pathname: string;
  nav: NavItem[];
  onOpenMore: () => void;
}) {
  useLanguage();
  const moreActive = nav.slice(4).some((item) => isActive(pathname, item.href));
  const visible = nav.slice(0, 4);
  const hasMore = nav.length > 4;
  return (
    <nav
      aria-label={t("Navigation principale")}
      className="no-print safe-bottom glass fixed inset-x-0 bottom-0 z-30 border-t border-line/80 lg:hidden"
    >
      <div
        className="grid gap-0.5 px-2 pt-1.5"
        style={{
          gridTemplateColumns: `repeat(${visible.length + (hasMore ? 1 : 0)}, minmax(0, 1fr))`,
        }}
      >
        {visible.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex flex-col items-center gap-0.5 rounded-xl py-1.5 transition",
                active ? "text-brand-700" : "text-muted",
              )}
            >
              <span
                className={cn(
                  "grid h-8 w-12 place-items-center rounded-xl transition",
                  active && "bg-brand-50",
                )}
              >
                <Icon name={item.icon} size={20} />
              </span>
              <span
                className={cn(
                  "text-[9.5px] leading-none",
                  active ? "font-semibold" : "font-medium",
                )}
              >
                {t(item.label)}
              </span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={onOpenMore}
          className={cn(
            "flex flex-col items-center gap-0.5 rounded-xl py-1.5 transition",
            moreActive ? "text-brand-700" : "text-muted",
            !hasMore && "hidden",
          )}
        >
          <span
            className={cn(
              "grid h-8 w-12 place-items-center rounded-xl transition",
              moreActive && "bg-brand-50",
            )}
          >
            <Icon name="more" size={20} />
          </span>
          <span
            className={cn(
              "text-[9.5px] leading-none",
              moreActive ? "font-semibold" : "font-medium",
            )}
          >
            {t("Plus")}
          </span>
        </button>
      </div>
    </nav>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  useLanguage();
  const nextPath = usePathname();
  const pathname = useSyncExternalStore(
    subscribeSidebar,
    () => nextPath === "/offline-app" ? window.location.pathname : nextPath,
    () => nextPath,
  );
  const [moreOpen, setMoreOpen] = useState(false);
  const { user, loading: authLoading } = useAuth();
  const accountHref = !user
    ? "/login"
    : user.role === "pilgrim"
      ? "/pilgrim/profile"
      : user.role === "client"
        ? "/client/profile"
        : canAccessPage(user.roles ?? user.role, "/settings")
          ? "/settings"
          : roleHome(user?.roles ?? user?.role);
  const accountLabel = user ? "Compte" : "Connexion";
  const sidebarCollapsed = useSyncExternalStore(
    subscribeSidebar,
    readSidebarSnapshot,
    SIDEBAR_SERVER_SNAPSHOT,
  );

  // Authentication pages are standalone and must not show the app navigation.
  if (pathname === "/login" || pathname === "/register") {
    return <>{children}</>;
  }

  // The public landing page is standalone until a session exists.
  if (pathname === "/" && (authLoading || !user)) {
    return (
      <>
        <Bootstrap />
        {children}
      </>
    );
  }

  // The offline fallback is a full-screen experience with its own navigation.
  if (pathname === "/offline") {
    return (
      <>
        <Bootstrap />
        {children}
      </>
    );
  }

  const nav = navForRole(user?.role);
  return (
    <RoleGate path={pathname}>
    <div className="min-h-dvh">
      <Bootstrap />
      <Sidebar
        pathname={pathname}
        user={user}
        collapsed={sidebarCollapsed}
        onToggle={() => writeSidebarCollapsed(!sidebarCollapsed)}
      />
      <div
        className={cn(
          "transition-[padding] duration-300",
          sidebarCollapsed ? "lg:pl-[76px]" : "lg:pl-[264px]",
        )}
      >
        <MobileHeader onOpenMore={() => setMoreOpen(true)} user={user} />
        <main className="mx-auto w-full max-w-[1180px] overflow-x-hidden px-4 pt-4 pb-28 sm:px-6 lg:px-8 lg:pt-8 lg:pb-12">
          <OfflineBanner />
          {children}
        </main>
      </div>
      <BottomNav nav={nav} pathname={pathname} onOpenMore={() => setMoreOpen(true)} />

      <Sheet
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title={t("Plus")}
        description={
          user
            ? `${user.name} · ${AUTH_ROLE_LABELS[user.role]}`
            : "Aucun compte · mode local"
        }
      >
        <div className="space-y-1 pb-2">
          {nav.slice(4).map((item) => (
            <NavLink
              key={item.href}
              item={item}
              pathname={pathname}
              variant="mobile"
              onNavigate={() => setMoreOpen(false)}
            />
          ))}
        </div>
        <div className="mt-2 flex items-center justify-between gap-3 rounded-2xl bg-canvas px-3.5 py-3">
          <div className="min-w-0">
            <p className="truncate text-[12px] font-semibold text-ink">
              {t(user ? user.email : "Aucun compte connecté")}
            </p>
            <p className="truncate text-[10.5px] text-muted">
              {t(
                user
                  ? AUTH_ROLE_LABELS[user.role]
                  : "Données locales uniquement",
              )}
            </p>
          </div>
          <Link
            href={asRoute(accountHref)}
            onClick={() => setMoreOpen(false)}
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 text-[11px] font-semibold text-brand-700 ring-1 ring-line"
          >
            <Icon
              name={
                user
                  ? user.role === "pilgrim" || user.role === "client"
                    ? "user"
                    : "settings"
                  : "shield"
              }
              size={12}
            />
            {t(accountLabel)}
          </Link>
        </div>
        {t(
          user && (
            <div className="mt-2">
              <LogoutButton onDone={() => setMoreOpen(false)} />
            </div>
          ),
        )}
      </Sheet>
    </div>
    </RoleGate>
  );
}

export function Fab({
  href,
  label,
  icon = "plus",
}: {
  href: string;
  label: string;
  icon?: IconName;
}) {
  useLanguage();
  return (
    <Link
      href={asRoute(href)}
      aria-label={label}
      className="no-print fixed right-4 bottom-[calc(5.2rem+env(safe-area-inset-bottom))] z-20 inline-flex h-12 items-center gap-2 rounded-2xl bg-brand-700 px-4 text-[13px] font-semibold text-white shadow-[0_14px_30px_-12px_rgba(10,102,89,0.7)] transition active:scale-95 lg:hidden"
    >
      <Icon name={icon} size={18} />
      {t(label)}
    </Link>
  );
}
