import { redirect } from "next/navigation";
import { getSessionContext } from "@/features/auth/session";
import { ConvivenciaNav } from "@/features/convivencia/ConvivenciaNav";

// utp entra solo por la Articulación PME (el PME es transversal) y
// psicologo solo por Informes profesionales -- ninguno de los dos gana
// acceso a casos/situaciones/expedientes: eso lo sigue bloqueando RLS, y
// ConvivenciaNav le muestra únicamente su pestaña correspondiente.
const MODULE_ROLES = ["director", "superadmin", "convivencia", "inspectoria_general", "utp", "psicologo"] as const;

export default async function ConvivenciaLayout({ children }: { children: React.ReactNode }) {
  const session = await getSessionContext();
  if (!session || !session.roles.some((r) => MODULE_ROLES.includes(r as (typeof MODULE_ROLES)[number]))) {
    redirect("/plataforma/dashboard");
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-slate-900">Convivencia Educativa</h1>
      </div>
      <div className="mt-4">
        <ConvivenciaNav roles={session.roles} />
      </div>
      <div className="mt-6">{children}</div>
    </div>
  );
}
