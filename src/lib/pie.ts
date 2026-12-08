import type { RoleCode } from "@/types/database";

/**
 * Situación PIE de una matrícula (un estudiante y un año escolar). Solo dice si
 * pertenece o no: diagnósticos y apoyos quedan en el módulo PIE.
 */

export const PIE_FROM_YEAR = 2027;

export type PieStatus = "pertenece" | "no_pertenece" | "pendiente";

export const PIE_OPTIONS: { value: PieStatus; label: string }[] = [
  { value: "pertenece", label: "Pertenece actualmente al PIE." },
  { value: "no_pertenece", label: "No pertenece al PIE." },
  { value: "pendiente", label: "Situación pendiente de verificación." },
];

/** Quienes registran y consultan la situación (mismos roles que en la base de datos). */
export const PIE_STATUS_ROLES: RoleCode[] = ["director", "utp", "superadmin", "inspectoria_general", "administrativo", "pie"];
/** Quienes ven la nómina de coordinación. */
export const PIE_COORDINATION_ROLES: RoleCode[] = ["pie", "director", "utp", "superadmin"];

export function pieApplies(year: number | string | null | undefined): boolean {
  return Number(year) >= PIE_FROM_YEAR;
}

const BACKGROUND: Record<string, string> = {
  activo: "con registro PIE activo",
  en_evaluacion: "en evaluación PIE",
  egresado: "egresado/a del PIE",
};

/** Antecedente del año anterior. Informa, pero no define la situación del año nuevo. */
export function pieBackgroundText(status: string | null | undefined, year: number | string): string {
  const previous = Number(year) - 1;
  return status && BACKGROUND[status]
    ? `Antecedente ${previous}: ${BACKGROUND[status]}.`
    : `Sin registro PIE ${previous} en la plataforma.`;
}
