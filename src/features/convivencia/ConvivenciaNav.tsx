"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import type { RoleCode } from "@/types/database";

const ITEMS = [
  { label: "Resumen", href: "/plataforma/convivencia" },
  { label: "Casos", href: "/plataforma/convivencia/casos" },
  { label: "Situaciones", href: "/plataforma/convivencia/situaciones" },
  { label: "Seguimientos", href: "/plataforma/convivencia/seguimientos" },
  { label: "Entrevistas", href: "/plataforma/convivencia/entrevistas" },
  { label: "Acciones preventivas", href: "/plataforma/convivencia/preventivas" },
  { label: "Plan de Gestión", href: "/plataforma/convivencia/plan-gestion" },
  { label: "Articulación PME", href: "/plataforma/convivencia/pme" },
  { label: "Informes profesionales", href: "/plataforma/convivencia/informes" },
  { label: "Protocolos", href: "/plataforma/convivencia/protocolos" },
  { label: "Reportes", href: "/plataforma/convivencia/reportes" },
];

// utp solo entra al módulo por el PME (transversal) y psicologo solo por
// Informes profesionales -- ninguno de los dos accede a
// casos/situaciones/expedientes ni al resto de la gestión de Convivencia.
const FULL_MODULE_ROLES = ["director", "superadmin", "convivencia", "inspectoria_general"];

export function ConvivenciaNav({ roles }: { roles: RoleCode[] }) {
  const pathname = usePathname();
  const hasFullAccess = roles.some((r) => FULL_MODULE_ROLES.includes(r));
  const utpOnly = !hasFullAccess && roles.includes("utp");
  const psicologoOnly = !hasFullAccess && !utpOnly && roles.includes("psicologo");

  const items = utpOnly
    ? ITEMS.filter((i) => i.href === "/plataforma/convivencia/pme")
    : psicologoOnly
      ? ITEMS.filter((i) => i.href === "/plataforma/convivencia/informes")
      : ITEMS;

  return (
    <nav className="-mx-1 flex gap-1 overflow-x-auto pb-1">
      {items.map((item) => {
        const active = item.href === "/plataforma/convivencia" ? pathname === item.href : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
              active ? "bg-brand-700 text-white" : "text-slate-600 hover:bg-slate-100"
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
