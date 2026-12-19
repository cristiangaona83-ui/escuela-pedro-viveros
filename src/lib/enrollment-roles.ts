import type { RoleCode } from "@/types/database";

/**
 * Quienes matriculan, ven la agenda de contactos y eliminan una matrícula
 * ingresada por error. La base de datos exige la misma lista (migraciones 0075
 * y 0076): si cambia aquí, también debe cambiar allá.
 */
export const ENROLLMENT_ROLES: RoleCode[] = ["director", "utp", "superadmin", "inspectoria_general", "administrativo", "convivencia", "pie"];

/** Quienes emiten el Certificado de Matrícula (0074; Convivencia y PIE desde 0079). */
export const ENROLLMENT_CERTIFICATE_ROLES: RoleCode[] = ["director", "utp", "superadmin", "inspectoria_general", "administrativo", "convivencia", "pie"];
