import type { RoleCode } from "@/types/database";

/**
 * Quienes matriculan, ven la agenda de contactos y eliminan una matrícula
 * ingresada por error. La base de datos exige la misma lista (migraciones 0075,
 * 0076 y 0081): si cambia aquí, también debe cambiar allá. Convivencia y PIE ya
 * no entran por su rol: se les da el rol "Matrícula y agenda" a quien corresponda
 * (Administración → Usuarios y roles).
 */
export const ENROLLMENT_ROLES: RoleCode[] = ["director", "utp", "superadmin", "inspectoria_general", "administrativo", "matricula"];

/** Quienes emiten el Certificado de Matrícula (0074; Convivencia y PIE desde 0079). */
export const ENROLLMENT_CERTIFICATE_ROLES: RoleCode[] = ["director", "utp", "superadmin", "inspectoria_general", "administrativo", "convivencia", "pie"];
