import type { RoleCode } from "@/types/database";

/**
 * Retiro de estudiantes (supabase/migrations/0078_documentos_de_retiro.sql).
 * La base de datos exige las mismas listas: si cambian aquí, también allá.
 */

/** Quienes registran un retiro (withdraw_student) y reintentan la emisión de sus documentos. */
export const WITHDRAW_ROLES: RoleCode[] = ["director", "utp", "administrativo", "superadmin", "inspectoria_general", "convivencia"];

/**
 * Quienes ven y descargan la Constancia de retiro y el Certificado de traslado:
 * los que ven certificados (director, UTP, administrativo, superadmin) más
 * Inspectoría General. También son quienes pueden leer la firma del Director,
 * así que solo ellos archivan el PDF (nunca queda archivado sin firma).
 */
export const WITHDRAWAL_DOCUMENT_ROLES: RoleCode[] = ["director", "utp", "administrativo", "superadmin", "inspectoria_general"];

export const WITHDRAWAL_CERT_TYPES = ["constancia_retiro", "certificado_traslado"] as const;
export type WithdrawalCertType = (typeof WITHDRAWAL_CERT_TYPES)[number];

export const WITHDRAWAL_CERT_LABELS: Record<WithdrawalCertType, string> = {
  constancia_retiro: "Constancia de retiro",
  certificado_traslado: "Certificado de traslado",
};

export function isWithdrawalCertType(value: string): value is WithdrawalCertType {
  return (WITHDRAWAL_CERT_TYPES as readonly string[]).includes(value);
}
