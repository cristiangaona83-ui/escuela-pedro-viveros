import type { RoleCode } from "@/types/database";
import { ENROLLMENT_ROLES } from "@/lib/enrollment-roles";

/**
 * Situación PIE de una matrícula (un estudiante y un año escolar). Solo dice si
 * pertenece o no: diagnósticos y apoyos quedan en el módulo PIE.
 */

export const PIE_FROM_YEAR = 2027;

export type PieStatus = "pertenece" | "no_pertenece" | "pendiente";

export const PIE_OPTIONS: { value: PieStatus; label: string }[] = [
  { value: "pertenece", label: "Pertenece al PIE." },
  { value: "no_pertenece", label: "No pertenece al PIE." },
  { value: "pendiente", label: "Pendiente de verificación." },
];

/** Textos del apartado único, iguales en el formulario, las fichas PDF y la ficha del estudiante. */
export const SUPPORT_SECTION_TITLE = "Apoyos educativos y Programa de Integración Escolar (PIE)";
export const OTHER_SUPPORT_QUESTION = "¿Requiere otros apoyos educativos o psicosociales?";
export const OTHER_SUPPORT_EXAMPLES =
  "Por ejemplo: reforzamiento pedagógico, acompañamiento socioemocional, apoyo psicosocial, acompañamiento desde Convivencia Educativa o apoyo en la adaptación escolar.";
export const NOT_CONDITIONING = "Esta información no condiciona la matrícula.";

export function pieQuestion(year: number | string): string {
  return `Situación del estudiante respecto del PIE – Año escolar ${year}`;
}

/** Quienes registran y consultan la situación (mismos roles que en la base de datos). */
export const PIE_STATUS_ROLES: RoleCode[] = [...ENROLLMENT_ROLES, "pie"];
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
