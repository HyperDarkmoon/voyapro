"use client";
import { t } from "@/lib/locale";
import { useLanguage } from "@/components/language";


import { useEffect, useState, type FormEvent } from "react";
import { AUTH_ROLES, AUTH_ROLE_LABELS, type AuthUser } from "@/lib/auth";
import { createWorkspaceAccount, fetchWorkspaceAccounts, updateWorkspaceRole } from "@/lib/api";
import { Avatar, Button, Card, Field, Input, PageHeader, Select, useToast } from "@/components/ui";

const roles = AUTH_ROLES.filter(role => role !== "admin");
type Role = (typeof roles)[number];
const empty = { name: "", email: "", password: "", role: "client" as Role };

function RoleOptions() {
  useLanguage();
  return roles.map(role => <option key={role} value={role}>{t(AUTH_ROLE_LABELS[role])}</option>);
}

export function AccountsView() {
  useLanguage();
  const toast = useToast();
  const [users, setUsers] = useState<AuthUser[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [form, setForm] = useState(empty);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    fetchWorkspaceAccounts()
      .then(data => { if (active) setUsers(data.users); })
      .catch(() => { if (active) setLoadError("Impossible de charger les comptes. Vérifiez votre connexion et rechargez la page."); });
    return () => { active = false; };
  }, []);

  async function create(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const { user } = await createWorkspaceAccount(form);
      setUsers(current => [...(current ?? []), user]);
      setForm(empty);
      toast("Compte créé.", "success");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Création impossible.", "danger");
    } finally {
      setBusy(false);
    }
  }

  async function assign(userId: string, role: Role) {
    setBusy(true);
    try {
      const { user } = await updateWorkspaceRole(userId, role);
      setUsers(current => current?.map(item => item.id === user.id ? user : item) ?? []);
      toast("Rôle mis à jour.", "success");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Modification impossible.", "danger");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader eyebrow={t("Administration")} title={t("Comptes et rôles")} subtitle={t("Créez les comptes et attribuez leurs accès.")} />
      {t(loadError && <p role="alert" className="text-sm text-muted">{t(loadError)}</p>)}
      {t(!loadError && !users && <p role="status" className="text-sm text-muted">{t("Chargement des comptes…")}</p>)}
      {t(users && <>
        <Card className="p-5">
          <h2 className="mb-4 font-semibold">{t("Créer un compte")}</h2>
          <form onSubmit={create} className="grid gap-3 sm:grid-cols-2">
            <Field label={t("Nom")}><Input required value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} /></Field>
            <Field label={t("E-mail")}><Input required type="email" value={form.email} onChange={event => setForm({ ...form, email: event.target.value })} /></Field>
            <Field label={t("Mot de passe")}><Input required type="password" autoComplete="new-password" minLength={8} value={form.password} onChange={event => setForm({ ...form, password: event.target.value })} /></Field>
            <Field label={t("Rôle")}><Select value={form.role} onChange={event => setForm({ ...form, role: event.target.value as Role })}><RoleOptions /></Select></Field>
            <div><Button type="submit" disabled={busy}>{t("Créer le compte")}</Button></div>
          </form>
        </Card>
        <Card className="divide-y divide-line px-5">
          {users.map(user => (
            <div key={user.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
              <div className="flex min-w-0 items-center gap-3">
                <Avatar name={user.name} photo={user.avatar} />
                <div><p className="break-words font-semibold">{user.name}</p>
                <p className="break-all text-sm text-muted">{user.email}</p></div>
              </div>
              {t(user.role === "admin" ? <span className="text-sm text-muted">{t(AUTH_ROLE_LABELS.admin)}</span> : (
                <Select aria-label={`Rôle de ${user.name}`} value={user.role} disabled={busy} onChange={event => void assign(user.id, event.target.value as Role)}>
                  <RoleOptions />
                </Select>
              ))}
            </div>
          ))}
        </Card>
      </>)}
    </div>
  );
}
