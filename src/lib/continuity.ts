/** Funciones puras de continuidad (sin acceso a datos). */

/** RUN comparable: sin puntos, guion ni espacios. */
export function runKey(run: string | null | undefined): string {
  return (run ?? "").toUpperCase().replace(/[^0-9K]/g, "");
}

interface RequestContext {
  levelRequested: string | null;
  admissionType: string | null;
  /** Datos del año anterior / destino para ese RUN, si existen. */
  student: {
    previousCourse: string | null;
    projectedLevel: string | null;
    graduates: boolean;
    enrolledCourse: string | null;
    pendingResolution?: boolean;
  } | null;
  /** Cuántas solicitudes de la misma campaña tienen ese RUN. */
  sameRunRequests: number;
}

/**
 * Cosas que Inspectoría debe mirar antes de matricular. Solo avisa: nunca cambia
 * el curso que pidió la familia.
 */
export function requestAlerts({ levelRequested, admissionType, student, sameRunRequests }: RequestContext): string[] {
  const alerts: string[] = [];
  if (student?.enrolledCourse) alerts.push(`Ya tiene matrícula en ${student.enrolledCourse}`);
  if (sameRunRequests > 1) alerts.push(`${sameRunRequests} solicitudes con el mismo RUN`);
  if (student?.pendingResolution) alerts.push("Promoción pendiente de resolución: el curso de destino es provisional (no impide matricular)");
  if (student?.previousCourse && student.graduates) {
    alerts.push(`Cursa ${student.previousCourse}: egresa este año`);
  } else if (student?.projectedLevel && levelRequested && student.projectedLevel !== levelRequested) {
    alerts.push(`Pide ${levelRequested}, pero por su curso actual correspondería ${student.projectedLevel}`);
  }
  if (admissionType === "Continuidad" && !student?.previousCourse) {
    alerts.push("Indica continuidad, pero el RUN no figura en el año anterior");
  }
  return alerts;
}
