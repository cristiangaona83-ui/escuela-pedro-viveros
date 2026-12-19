import type { RoleCode } from "@/types/database";

/**
 * Retiro de estudiantes (supabase/migrations/0078 y 0079).
 * La base de datos exige las mismas listas: si cambian aquí, también allá.
 */

/** Quienes registran un retiro (withdraw_student) y reintentan la emisión de sus documentos. */
export const WITHDRAW_ROLES: RoleCode[] = ["director", "utp", "administrativo", "superadmin", "inspectoria_general", "convivencia", "pie"];

/**
 * Quienes ven y descargan la Constancia de retiro y el Certificado de traslado.
 * Son los mismos que registran retiros, y todos pueden leer la firma del
 * Director (0078 y 0079), así que el PDF siempre se archiva firmado.
 */
export const WITHDRAWAL_DOCUMENT_ROLES: RoleCode[] = WITHDRAW_ROLES;

export const WITHDRAWAL_CERT_TYPES = ["constancia_retiro", "certificado_traslado"] as const;
export type WithdrawalCertType = (typeof WITHDRAWAL_CERT_TYPES)[number];

export const WITHDRAWAL_CERT_LABELS: Record<WithdrawalCertType, string> = {
  constancia_retiro: "Constancia de retiro",
  certificado_traslado: "Certificado de traslado",
};

export function isWithdrawalCertType(value: string): value is WithdrawalCertType {
  return (WITHDRAWAL_CERT_TYPES as readonly string[]).includes(value);
}
