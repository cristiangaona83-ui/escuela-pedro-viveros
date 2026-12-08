/**
 * Proceso de matrícula: tipos, contenido inicial y reglas de fechas.
 *
 * El contenido vigente se administra en Administración → Sitio web → Matrícula
 * (school_config, key "matricula_proceso"). Lo de aquí es solo el valor inicial
 * mientras no se haya guardado nada desde el panel.
 */

export interface EnrollmentDay {
  /** YYYY-MM-DD */
  date: string;
  levels: string;
  hours: string;
  /** Jornada para estudiantes nuevos asignados por el SAE. */
  sae: boolean;
  /** Horario distinto al habitual. */
  special: boolean;
  /** Último día del proceso. */
  last: boolean;
}

export interface EnrollmentContent {
  bannerActive: boolean;
  /** Primer y último día (inclusive, hora de Chile) en que se muestra el banner. */
  publishFrom: string;
  publishUntil: string;
  bannerTitle: string;
  bannerSubtitle: string;
  bannerHighlights: string[];
  bannerButton: string;
  title: string;
  intro: string;
  calendar: EnrollmentDay[];
  documentGroups: { title: string; items: string[] }[];
  indications: string[];
  /** Aviso destacado al final de las indicaciones. */
  notice: string;
  placeName: string;
  placeAddress: string;
  /** Persona responsable del proceso. Sin nombre, la tarjeta no se muestra. */
  contactHeading: string;
  contactName: string;
  contactRole: string;
  contactDescription: string;
  contactPlace: string;
}

const day = (date: string, levels: string, hours: string, flags: Partial<EnrollmentDay> = {}): EnrollmentDay => ({
  date,
  levels,
  hours,
  sae: false,
  special: false,
  last: false,
  ...flags,
});

export const DEFAULT_ENROLLMENT: EnrollmentContent = {
  bannerActive: true,
  publishFrom: "2026-12-01",
  publishUntil: "2026-12-22",
  bannerTitle: "Matrículas 2027",
  bannerSubtitle: "Del 9 al 22 de diciembre de 2026",
  bannerHighlights: ["Estudiantes nuevos y de continuidad", "Pre-Kínder a 8° Básico", "Matrícula presencial y gratuita"],
  bannerButton: "Ver calendario y documentación",
  title: "Proceso de Matrícula 2027",
  intro:
    "La Dirección de la Escuela Profesor Pedro Viveros Ormeño informa a todos los padres, madres y apoderados las fechas, horarios y documentación necesaria para formalizar la matrícula correspondiente al año escolar 2027.",
  calendar: [
    day("2026-12-09", "Estudiantes nuevos (SAE)", "11:30 a 13:00 hrs.", { sae: true, special: true }),
    day("2026-12-10", "Pre-Kínder y Kínder", "08:30 a 13:00 hrs."),
    day("2026-12-11", "Estudiantes nuevos (SAE)", "11:45 a 13:00 hrs.", { sae: true, special: true }),
    day("2026-12-14", "1° y 2° Básico", "08:30 a 13:00 hrs."),
    day("2026-12-15", "3° y 4° Básico", "08:30 a 13:00 hrs."),
    day("2026-12-16", "5° y 6° Básico", "08:30 a 13:00 hrs."),
    day("2026-12-17", "7° y 8° Básico", "08:30 a 13:00 hrs."),
    day("2026-12-18", "Estudiantes nuevos (SAE) y rezagados", "08:30 a 12:00 hrs.", { sae: true }),
    day("2026-12-21", "Estudiantes nuevos (SAE) y rezagados", "08:30 a 13:00 hrs.", { sae: true }),
    day("2026-12-22", "Estudiantes nuevos (SAE) y rezagados", "08:30 a 13:00 hrs.", { sae: true, last: true }),
  ],
  documentGroups: [
    {
      title: "Estudiantes y apoderados nacionales",
      items: [
        "Cédula de identidad del apoderado/a.",
        "Certificado de nacimiento o cédula de identidad del estudiante.",
        "Comprobante de asignación SAE, si dispone de él, para estudiantes nuevos.",
      ],
    },
    {
      title: "Estudiantes y apoderados extranjeros",
      items: [
        "Cédula de identidad chilena, cuando corresponda.",
        "Identificador Provisorio Escolar (IPE) del estudiante, en caso de no contar con RUN.",
        "Identificador Provisorio del Apoderado (IPA), cuando corresponda.",
        "Comprobante de asignación SAE, si dispone de él, para estudiantes nuevos.",
      ],
    },
  ],
  indications: [
    "Los niveles señalados corresponden al curso que realizará el estudiante durante el año escolar 2027.",
    "Los apoderados que tengan hijos/as en distintos niveles podrán realizar todas las matrículas en una misma jornada, preferentemente el día correspondiente al curso del hijo/a menor.",
    "Los estudiantes nuevos asignados mediante el SAE podrán matricularse durante cualquiera de las jornadas de atención establecidas.",
    "La distribución por niveles tiene una finalidad exclusivamente organizativa.",
    "Los días 9 y 11 de diciembre tendrán horarios especiales debido a la realización de ceremonias institucionales.",
    "Se solicita actualizar los datos personales y de contacto al momento de efectuar la matrícula.",
    "El proceso de matrícula es presencial y completamente gratuito.",
  ],
  notice: "Los estudiantes nuevos que no formalicen su matrícula dentro del período oficial perderán el cupo asignado mediante el SAE.",
  placeName: "Escuela Profesor Pedro Viveros Ormeño",
  placeAddress: "Los Copihues N.º 1033, Tejas Verdes, San Antonio.",
  contactHeading: "Encargada del proceso de matrícula",
  contactName: "Elizabeth Acevedo Silva",
  contactRole: "Inspectora General",
  contactDescription:
    "El proceso de matrícula estará a cargo de nuestra Inspectora General, quien será responsable de formalizar la matrícula de los estudiantes nuevos y de continuidad para el año escolar 2027, así como de orientar a los padres, madres y apoderados durante este proceso.",
  contactPlace: "Escuela Profesor Pedro Viveros Ormeño, Los Copihues N.º 1033, Tejas Verdes, San Antonio.",
};

/** Fecha de hoy en Chile (YYYY-MM-DD), sin depender de la zona horaria del servidor. */
export function santiagoToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export type BannerStatus = "visible" | "desactivado" | "programado" | "finalizado";

export function bannerStatus(content: Pick<EnrollmentContent, "bannerActive" | "publishFrom" | "publishUntil">, today = santiagoToday()): BannerStatus {
  if (!content.bannerActive) return "desactivado";
  if (content.publishFrom && today < content.publishFrom) return "programado";
  if (content.publishUntil && today > content.publishUntil) return "finalizado";
  return "visible";
}

/** "2026-12-09" -> "Miércoles 9 de diciembre". */
export function enrollmentDayLabel(date: string): string {
  const value = new Date(`${date}T12:00:00Z`);
  if (Number.isNaN(value.getTime())) return date;
  const text = new Intl.DateTimeFormat("es-CL", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(value).replace(",", "");
  return text.charAt(0).toUpperCase() + text.slice(1);
}
