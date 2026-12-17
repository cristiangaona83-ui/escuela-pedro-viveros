import type { RoleCode } from "@/types/database";
import { ENROLLMENT_ROLES } from "@/lib/enrollment-roles";

/**
 * Alimentación Escolar – JUNAEB de una matrícula (un estudiante y un año escolar).
 * Es lo que declara la familia: no asigna ni confirma oficialmente el beneficio.
 * Sin respuesta ("") significa "sin información", nunca "No".
 */

export const MEALS_FROM_YEAR = 2027;

export const MEALS_SECTION_TITLE = "Alimentación Escolar – JUNAEB";
export const MEALS_DISCLAIMER =
  "Esta información la declara la familia para planificar la alimentación; no asigna ni confirma oficialmente el beneficio JUNAEB.";

export const MEALS_YES_NO = [
  { value: "si", label: "Sí" },
  { value: "no", label: "No" },
] as const;

export const MEALS_NEED_OPTIONS = [
  { value: "ninguna", label: "Ninguna" },
  { value: "selectividad", label: "Selectividad alimentaria" },
  { value: "alergia", label: "Alergia" },
  { value: "intolerancia", label: "Intolerancia" },
  { value: "otra", label: "Otra" },
] as const;

export type MealsYesNo = "" | "si" | "no";
export type MealsNeed = "" | (typeof MEALS_NEED_OPTIONS)[number]["value"];

export interface MealsData {
  breakfast: MealsYesNo;
  lunch: MealsYesNo;
  special_need: MealsNeed;
  special_need_detail: string;
}

export const MEALS_DETAIL_MAX = 300;

export function emptyMeals(): MealsData {
  return { breakfast: "", lunch: "", special_need: "", special_need_detail: "" };
}

/** La especificación se habilita cuando hay una necesidad distinta de "Ninguna". */
export function mealsNeedsDetail(need: MealsNeed): boolean {
  return need !== "" && need !== "ninguna";
}

export function mealsAnswered(m: MealsData): boolean {
  return Boolean(m.breakfast || m.lunch || m.special_need);
}

export function mealsApply(year: number | string | null | undefined): boolean {
  return Number(year) >= MEALS_FROM_YEAR;
}

/** Quienes consultan y registran (mismos roles que en la base de datos). */
export const MEALS_ROLES: RoleCode[] = ENROLLMENT_ROLES;

export function mealsLabel(options: readonly { value: string; label: string }[], value: string): string {
  return options.find((o) => o.value === value)?.label ?? "Sin respuesta";
}
