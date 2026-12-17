import type { RoleCode } from "@/types/database";

/**
 * Quienes matriculan y ven la agenda de contactos. La base de datos exige la
 * misma lista (migración 0075): si cambia aquí, también debe cambiar allá.
 */
export const ENROLLMENT_ROLES: RoleCode[] = ["director", "utp", "superadmin", "inspectoria_general", "administrativo", "convivencia", "pie"];
