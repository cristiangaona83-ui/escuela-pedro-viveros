/** Tipos de registro del Seguimiento Pedagógico (seguimiento preventivo de trayectorias). */
export const SUPPORT_CATEGORIES: Record<string, string> = {
  alerta_temprana: "Alerta temprana",
  baja_asistencia: "Baja asistencia",
  riesgo_repitencia: "Riesgo de repitencia",
  brecha_aprendizaje: "Brecha de aprendizaje",
  entrevista_apoderado: "Entrevista con apoderado/a",
  intervencion_pedagogica: "Intervención pedagógica",
  acompanamiento_socioemocional: "Acompañamiento socioemocional (reservado)",
  compromiso_asistencia: "Compromiso de asistencia",
  medida_apoyo: "Medida de apoyo",
  monitoreo_avance: "Monitoreo de avances",
};

/** Lo que registra Inspectoría General (misma lista que la política de la base de datos). */
export const INSPECTORIA_CATEGORIES = ["alerta_temprana", "baja_asistencia", "compromiso_asistencia", "entrevista_apoderado"];

export const SUPPORT_ROLES = ["director", "utp", "docente", "convivencia", "superadmin", "inspectoria_general"] as const;
