"use client";
import { LanguageSwitcher } from "./language";
import { t } from "@/lib/locale";
import { useLanguage } from "@/components/language";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Logo } from "@/components/app-shell";
import { roleHome } from "@/lib/access";
import { asRoute } from "@/components/ui";
import { useAuth } from "@/components/auth-provider";
import { Badge, Button, Card, Field, Input } from "@/components/ui";
import { Icon } from "@/components/icons";

type Mode = "login" | "register";

export function AuthForm({ mode }: { mode: Mode }) {
  useLanguage();
  const isRegister = mode === "register";
  const router = useRouter();
  const { user, loading, login, register } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!loading && user) router.replace(asRoute(roleHome(user.role)));
  }, [loading, user, router]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (isRegister && password !== confirmPassword) {
      setError("Les mots de passe ne correspondent pas.");
      return;
    }

    setPending(true);
    try {
      if (isRegister) {
        const account = await register({ name, email, password });
        router.replace(asRoute(roleHome(account.role)));
      } else {
        const account = await login({ email, password });
        router.replace(asRoute(roleHome(account.role)));
      }
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Une erreur est survenue.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-canvas px-4 py-10">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_10%,rgba(10,102,89,0.13),transparent_38%),radial-gradient(circle_at_85%_90%,rgba(244,183,64,0.16),transparent_36%)]" />

      <div className="relative w-full max-w-[420px] animate-rise">
        <div className="flex items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex"
            aria-label={t("VoyaPro — Accueil")}
          >
            <Logo />
          </Link>
          <LanguageSwitcher />
        </div>

        <Card className="mt-6 p-6 shadow-[0_24px_70px_-40px_rgba(10,102,89,0.45)]">
          <Badge tone="brand">
            {t(isRegister ? "Nouveau compte" : "Espace sécurisé")}
          </Badge>
          <h1 className="mt-3 text-[26px] leading-tight font-semibold tracking-[-0.03em] text-ink">
            {t(isRegister ? "Créer votre compte" : "Se connecter")}
          </h1>
          <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">
            {t(
              isRegister
                ? "Créez votre compte client. Un administrateur peut ensuite vous attribuer un autre rôle."
                : "Retrouvez votre compte VoyaPro et vos données synchronisées.",
            )}
          </p>

          <form className="mt-5 space-y-4" onSubmit={handleSubmit}>
            {t(
              isRegister && (
                <Field label={t("Nom complet")} htmlFor="name" required>
                  <Input
                    id="name"
                    name="name"
                    autoComplete="name"
                    placeholder={t("Votre nom complet")}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    required
                    minLength={2}
                    maxLength={80}
                  />
                </Field>
              ),
            )}

            <Field label={t("Adresse e-mail")} htmlFor="email" required>
              <Input
                id="email"
                name="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder={t("vous@exemple.tn")}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </Field>

            <Field
              label={t("Mot de passe")}
              htmlFor="password"
              hint={
                isRegister
                  ? "8 caractères, une lettre et un chiffre"
                  : undefined
              }
              required
            >
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete={isRegister ? "new-password" : "current-password"}
                placeholder="••••••••"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                minLength={isRegister ? 8 : undefined}
                maxLength={200}
              />
            </Field>

            {t(
              isRegister && (
                <Field
                  label={t("Confirmer le mot de passe")}
                  htmlFor="confirm-password"
                  required
                >
                  <Input
                    id="confirm-password"
                    name="confirm-password"
                    type="password"
                    autoComplete="new-password"
                    placeholder="••••••••"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    required
                    minLength={8}
                    maxLength={200}
                  />
                </Field>
              ),
            )}

            {t(
              error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl bg-red-50 px-3 py-2.5 text-[11.5px] leading-relaxed text-red-700 ring-1 ring-red-200"
                >
                  <Icon name="alert" size={14} className="mt-0.5 shrink-0" />
                  <span>{t(error)}</span>
                </div>
              ),
            )}

            <Button
              type="submit"
              size="lg"
              className="w-full"
              disabled={pending}
            >
              {t(
                pending
                  ? "Veuillez patienter…"
                  : isRegister
                    ? "Créer le compte"
                    : "Se connecter",
              )}
            </Button>
          </form>

          <p className="mt-4 text-center text-[11.5px] text-muted">
            {t(isRegister ? "Déjà un compte ?" : "Pas encore de compte ?")}{" "}
            <Link
              href={isRegister ? "/login" : "/register"}
              className="font-semibold text-brand-700 hover:text-brand-800"
            >
              {t(isRegister ? "Se connecter" : "Créer un compte")}
            </Link>
          </p>
        </Card>

        <div className="mt-4 flex items-center justify-between gap-3 px-1">
          <Link
            href="/"
            className="text-[11px] font-medium text-muted hover:text-ink"
          >
            {t("Continuer en mode local")}
          </Link>
          <span className="text-[10px] text-muted">
            {t("Données locales conservées")}
          </span>
        </div>
      </div>
    </div>
  );
}
