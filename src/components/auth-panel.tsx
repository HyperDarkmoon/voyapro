"use client";
import { t } from "@/lib/locale";
import { useLanguage } from "@/components/language";

import { useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { AvatarUploader } from "@/components/avatar-uploader";
import { Icon } from "@/components/icons";
import {
  Badge,
  Button,
  Card,
  LinkButton,
  useToast,
} from "@/components/ui";
import { AUTH_ROLE_LABELS } from "@/lib/auth";

export function AuthPanel() {
  useLanguage();
  const { user, loading, logout } = useAuth();
  const toast = useToast();
  const [pending, setPending] = useState(false);

  async function handleLogout() {
    setPending(true);
    try {
      await logout();
      toast("Vous êtes déconnecté.");
    } catch (cause) {
      toast(
        cause instanceof Error ? cause.message : "Déconnexion impossible.",
        "danger",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
            <Icon name="shield" size={17} />
          </span>
          <div className="min-w-0">
            <h2 className="text-[13px] font-semibold text-ink">
              {t("Compte VoyaPro")}
            </h2>
            <p className="mt-0.5 text-[10.5px] leading-relaxed text-muted">
              {t(
                "Session sécurisée par cookie httpOnly. Les données locales restent accessibles hors connexion.",
              )}
            </p>
          </div>
        </div>
        {t(
          loading ? (
            <Badge tone="neutral" dot>
              {t("Vérification")}
            </Badge>
          ) : user ? (
            <Badge tone="success" dot>
              {t("Connecté")}
            </Badge>
          ) : (
            <Badge tone="neutral" dot>
              {t("Local")}
            </Badge>
          ),
        )}
      </div>

      {t(
        loading ? (
          <div className="mt-3 h-[58px] animate-pulse rounded-xl bg-canvas" />
        ) : user ? (
          <>
            <div className="mt-3 flex items-center gap-3 rounded-xl bg-canvas p-3">
              <AvatarUploader user={user} size="md" />
            </div>
            <div className="mt-3 rounded-xl bg-canvas p-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12.5px] font-semibold text-ink">
                  {user.name}
                </p>
                <p className="truncate text-[10.5px] text-muted">
                  {user.email}
                </p>
                <p className="mt-0.5 text-[10px] font-medium text-brand-700">
                  {t(AUTH_ROLE_LABELS[user.role])}
                </p>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                icon="logout"
                onClick={handleLogout}
                disabled={pending}
              >
                {t(pending ? "Déconnexion…" : "Se déconnecter")}
              </Button>
            </div>
          </>
        ) : (
          <>
            <div className="mt-3 rounded-xl bg-amber-50 px-3 py-2.5 text-[10.5px] leading-relaxed text-amber-900 ring-1 ring-amber-200">
              <p className="font-semibold">{t("Aucun compte connecté")}</p>
              <p className="mt-0.5">
                {t(
                  "Créez un compte ou connectez-vous pour préparer la synchronisation sécurisée et les prochains rôles. L’application locale reste utilisable sans compte.",
                )}
              </p>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <LinkButton
                href="/login"
                size="sm"
                variant="primary"
                icon="shield"
              >
                {t("Se connecter")}
              </LinkButton>
              <LinkButton
                href="/register"
                size="sm"
                variant="outline"
                icon="plus"
              >
                {t("Créer un compte")}
              </LinkButton>
            </div>
          </>
        ),
      )}
    </Card>
  );
}
