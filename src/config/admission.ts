/**
 * Sistema de Admisión Escolar y regularización "Anótate en la Lista": tipos y
 * contenido inicial. El contenido vigente se administra en Administración →
 * Sitio web → Admisión SAE (school_config, key "admision_sae").
 *
 * En cualquier texto, {año} se reemplaza por el año escolar del proceso.
 * Nombre, cargo y lugar de la persona encargada se toman del contenido de
 * Matrícula (un solo lugar donde actualizarlos).
 */

export interface AdmissionStage {
  /** Primer día, YYYY-MM-DD. */
  date: string;
  /** Último día cuando la etapa dura más de uno. */
  endDate?: string;
  /** Plazo abierto: se muestra como "Desde el …". */
  openEnded?: boolean;
  title: string;
  text: string;
  /** Etapa destacada (la regularización general de la comuna). */
  featured: boolean;
}

export interface AdmissionContent {
  published: boolean;
  year: number;
  title: string;
  subtitle: string;
  /** Un párrafo por línea. */
  intro: string;
  applyUrl: string;
  vacanciesUrl: string;
  saeUrl: string;
  infoUrl: string;
  supportUrl: string;
  stages: AdmissionStage[];
  /** Respaldo normativo que se muestra bajo el calendario. */
  source: string;
  steps: { title: string; text: string }[];
  showImportant: boolean;
  important: string[];
  contactTitle: string;
  contactDescription: string;
  supportPhone: string;
  supportMobile: string;
  supportHours: string;
  showHomeAccess: boolean;
  homeTitle: string;
  homeText: string;
  homeHighlight: string;
  homeButton: string;
}

export const DEFAULT_ADMISSION: AdmissionContent = {
  published: true,
  year: 2027,
  title: "Sistema de Admisión Escolar {año}",
  subtitle: "Proceso de Regularización – Anótate en la Lista {año}",
  intro: [
    "La Dirección de la Escuela Profesor Pedro Viveros Ormeño informa a las familias interesadas en formar parte de nuestra comunidad educativa las fechas y orientaciones establecidas por el Ministerio de Educación para solicitar vacantes correspondientes al año escolar {año}, mediante la plataforma oficial «Anótate en la Lista».",
    "Este proceso permite solicitar vacantes en nuestro establecimiento, desde Pre-Kínder hasta 8° Básico, de acuerdo con la disponibilidad de cupos y las disposiciones establecidas por el Sistema de Admisión Escolar.",
  ].join("\n"),
  applyUrl: "https://registropublicodigital.mineduc.gob.cl/rpd-app-registro-apoderado/login",
  vacanciesUrl: "https://vacantes.mineduc.cl/",
  saeUrl: "https://www.sistemadeadmisionescolar.cl/",
  infoUrl: "https://www.ayudamineduc.cl/ficha/periodo-de-regularizacion-anotate-en-la-lista",
  supportUrl: "https://www.ayudamineduc.cl/",
  stages: [
    {
      date: "2026-12-09",
      endDate: "2026-12-10",
      title: "Regularización exclusiva para estudiantes repitentes",
      text: "Dirigida a estudiantes que recibieron una asignación mediante el SAE y que, debido a la repitencia, necesitan solicitar una vacante en el curso correspondiente del establecimiento que les fue asignado.",
      featured: false,
    },
    {
      date: "2026-12-11",
      endDate: "2026-12-13",
      title: "Regularización exclusiva para postulantes sin asignación o asignados por cercanía",
      text: "Dirigida a estudiantes que no obtuvieron una vacante en los establecimientos de su listado de preferencias o que fueron asignados por cercanía durante el período complementario del SAE. Podrán solicitar vacantes en los establecimientos a los que postularon previamente.",
      featured: false,
    },
    {
      date: "2026-12-14",
      openEnded: true,
      title: "Inicio de la Regularización General",
      text: "Corresponde al inicio del proceso de regularización general para la Zona Norte, que incluye a la Región de Valparaíso y, por consiguiente, a la comuna de San Antonio. Está dirigido a las familias que requieren una vacante para el año escolar {año}, ya sea porque no participaron en el SAE, no obtuvieron una asignación o necesitan cambiar de establecimiento educacional.",
      featured: true,
    },
  ],
  source:
    "Fuente oficial: Resolución Exenta N.º 1.210 de 2026, Ministerio de Educación, que fija el calendario de admisión escolar para la postulación del año 2026 y admisión del año 2027.",
  steps: [
    {
      title: "Ingresar a la plataforma",
      text: "Acceder al portal oficial del Sistema de Admisión Escolar e ingresar con las credenciales correspondientes o crear una cuenta.",
    },
    {
      title: "Buscar nuestro establecimiento",
      text: "Buscar la Escuela Profesor Pedro Viveros Ormeño, ubicada en la comuna de San Antonio, Región de Valparaíso, y seleccionar el nivel requerido.",
    },
    {
      title: "Solicitar una vacante",
      text: "Registrar y confirmar la solicitud mediante la plataforma oficial. Las solicitudes se ordenan cronológicamente según la fecha y hora de su envío efectivo.",
    },
    {
      title: "Realizar seguimiento",
      text: "El apoderado podrá consultar el estado de su solicitud y su posición en la lista mediante la plataforma.",
    },
    {
      title: "Responder a la asignación",
      text: "En caso de existir una vacante y ser asignada, el apoderado recibirá una notificación y será contactado por el establecimiento. Dispondrá de dos días hábiles para responder.",
    },
    {
      title: "Formalizar la matrícula",
      text: "Una vez aceptada la vacante, el apoderado deberá coordinar con el establecimiento la formalización presencial de la matrícula.",
    },
  ],
  showImportant: true,
  important: [
    "La solicitud de vacantes se realiza exclusivamente mediante la plataforma oficial «Anótate en la Lista».",
    "El establecimiento no mantiene listas de espera presenciales ni registros paralelos de solicitudes.",
    "La inscripción en la plataforma no garantiza la asignación de una vacante.",
    "La asignación de cupos está sujeta a la disponibilidad existente en cada nivel y al orden cronológico de las solicitudes.",
    "Las presolicitudes realizadas durante el período de prerregistro no generan una posición en la lista hasta que son enviadas formalmente.",
    "Los apoderados deben mantener actualizados sus datos de contacto.",
    "El proceso de solicitud de vacantes y matrícula es completamente gratuito.",
    "La solicitud de una vacante y la formalización de la matrícula son procedimientos diferentes.",
  ],
  contactTitle: "Encargada institucional de matrícula",
  contactDescription:
    "Encargada del proceso de matrícula y de la orientación a las familias que requieran formalizar la incorporación de estudiantes a nuestro establecimiento.",
  supportPhone: "600 600 26 26",
  supportMobile: "2 2353 6750",
  supportHours: "Lunes a viernes de 08:00 a 18:00 hrs.",
  showHomeAccess: true,
  homeTitle: "¿Buscas una vacante para el {año}?",
  homeText: "Solicita una vacante en nuestro establecimiento mediante la plataforma oficial Anótate en la Lista del Ministerio de Educación.",
  homeHighlight: "Regularización General desde el 14 de diciembre de 2026",
  homeButton: "Conoce el proceso de admisión",
};

const monthName = (value: Date) => new Intl.DateTimeFormat("es-CL", { timeZone: "UTC", month: "long" }).format(value);

/** "9 y 10 de diciembre de 2026", "Del 11 al 13 de diciembre de 2026", "Desde el 14 de diciembre de 2026". */
export function admissionStageLabel(stage: Pick<AdmissionStage, "date" | "endDate" | "openEnded">): string {
  const parse = (date: string) => new Date(`${date}T12:00:00Z`);
  const start = parse(stage.date);
  if (Number.isNaN(start.getTime())) return stage.date;
  const full = (d: Date) => `${d.getUTCDate()} de ${monthName(d)} de ${d.getUTCFullYear()}`;
  if (stage.openEnded) return `Desde el ${full(start)}`;

  const end = stage.endDate ? parse(stage.endDate) : null;
  if (!end || Number.isNaN(end.getTime()) || end <= start) return full(start);
  if (end.getUTCFullYear() !== start.getUTCFullYear()) return `Del ${full(start)} al ${full(end)}`;
  if (end.getUTCMonth() !== start.getUTCMonth()) return `Del ${start.getUTCDate()} de ${monthName(start)} al ${full(end)}`;
  const consecutive = end.getUTCDate() - start.getUTCDate() === 1;
  return consecutive ? `${start.getUTCDate()} y ${full(end)}` : `Del ${start.getUTCDate()} al ${full(end)}`;
}

export function withYear(text: string, year: number): string {
  return text.replaceAll("{año}", String(year));
}

/** Solo enlaces https: lo que se escribe en el panel nunca puede ejecutar nada en el sitio. */
export function safeHttpsUrl(url: string): string | null {
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === "https:" ? parsed.href : null;
  } catch {
    return null;
  }
}
