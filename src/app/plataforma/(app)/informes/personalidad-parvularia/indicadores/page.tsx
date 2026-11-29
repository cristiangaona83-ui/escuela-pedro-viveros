import type { Metadata } from "next";
import { ListChecks, Users } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { getSessionContext } from "@/features/auth/session";
import { canWrite } from "@/features/auth/can";
import { getEarlyCatalog } from "@/services/early-personality";
import { EarlyIndicatorManager } from "@/features/early-personality/EarlyIndicatorManager";

export const metadata: Metadata = { title: "Indicadores — Informe de Personalidad Prebásica" };

const ALLOWED_ROLES = ["director", "utp", "superadmin"] as const;

export default async function EarlyIndicatorsPage() {
  const session = await getSessionContext();
  if (!session || !canWrite(session.roles, [...ALLOWED_ROLES])) {
    return (
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Indicadores</h1>
        <div className="mt-6">
          <EmptyState icon={Users} title="Sin acceso" description="Solo Dirección y UTP pueden administrar los indicadores." />
        </div>
      </div>
    );
  }

  const { groups, indicators } = await getEarlyCatalog();

  return (
    <div>
      <Breadcrumbs
        items={[
          { label: "Gestión Pedagógica", href: "/plataforma/areas/utp" },
          { label: "Informes", href: "/plataforma/informes?nivel=prebasica" },
          { label: "Indicadores de Personalidad (Prebásica)" },
        ]}
      />
      <div className="mt-2 flex items-center gap-3">
        <ListChecks className="h-6 w-6 text-brand-700" />
        <h1 className="text-2xl font-semibold text-slate-900">Indicadores del Informe de Personalidad</h1>
      </div>
      <p className="mt-1 max-w-3xl text-sm text-slate-500">
        Cambia los textos, agrega, reordena o desactiva indicadores de Prekínder y Kínder. Los informes ya registrados conservan lo evaluado.
        Si cambias el texto de un indicador, también cambia en los informes ya hechos; si quieres que midan algo distinto, desactiva el
        anterior y agrega uno nuevo.
      </p>

      <div className="mt-6">
        <EarlyIndicatorManager initialGroups={groups} initialIndicators={indicators} />
      </div>
    </div>
  );
}
