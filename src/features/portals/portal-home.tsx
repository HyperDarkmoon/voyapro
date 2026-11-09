"use client";

import { useAuth } from "@/components/auth-provider";
import { Card, PageHeader } from "@/components/ui";
import { AUTH_ROLE_LABELS } from "@/lib/auth";

const titles = {
  guide: "Espace accompagnateur",
  pilgrim: "Mon Omra",
  client: "Mes voyages",
  partnerships: "Espace partenaire",
};

export function PortalHome({ portal }: { portal: keyof typeof titles }) {
  const { user } = useAuth();
  return (
    <div className="space-y-5">
      <PageHeader eyebrow="VoyaPro" title={titles[portal]} subtitle={user?.name} />
      <Card className="p-5">
        <h2 className="font-semibold">{AUTH_ROLE_LABELS[portal]}</h2>
        <p className="mt-2 text-sm text-muted">Votre accès est prêt. Les dossiers, voyages et groupes attribués seront disponibles dans une prochaine phase.</p>
      </Card>
    </div>
  );
}
