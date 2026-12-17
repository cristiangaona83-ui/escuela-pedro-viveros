/** Agenda de contactos de apoderados por curso (matrículas desde 2027). */

export const AGENDA_FROM_YEAR = 2027;

export interface AgendaContact {
  name: string;
  relationship: string;
  phone: string;
  phoneAlt: string;
}

export interface AgendaStudent {
  studentId: string;
  name: string;
  /** RUN del estudiante, ya con formato. */
  run: string;
  /** Domicilio del estudiante: calle y número, sector y comuna. */
  address: string;
  guardian: AgendaContact | null;
  substitute: AgendaContact | null;
}

export interface AgendaCourse {
  id: string;
  label: string;
  students: AgendaStudent[];
}

/** Para el enlace `tel:` del teléfono. */
export function telHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}
