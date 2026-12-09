/**
 * Reglas y textos de la promoción escolar (Decreto N.º 67/2018 y Reglamento de
 * Evaluación del establecimiento). Funciones puras: nada aquí decide la
 * situación final, solo señala qué casos requieren análisis.
 */
import type { RoleCode } from "@/types/database";

/** Desde este año el informe de cierre exige respaldo; los anteriores no cambian. */
export const PROMOTION_FROM_YEAR = 2026;
export const ATTENDANCE_MINIMUM = 85;

export const PROMOTION_MANAGER_ROLES: RoleCode[] = ["director", "utp", "superadmin"];
/** Dirección y UTP registran y deshacen resoluciones y editan los textos (superadmin como respaldo técnico). */
export const PROMOTION_CONFIRM_ROLES: RoleCode[] = ["director", "utp", "superadmin"];
/** Solo Dirección administra el Reglamento. */
export const PROMOTION_DIRECTOR_ROLES: RoleCode[] = ["director", "superadmin"];
export const PROMOTION_ACCESS_ROLES: RoleCode[] = ["director", "utp", "superadmin", "inspectoria_general", "docente", "pie", "convivencia"];

export type PromotionReason = "asistencia" | "rendimiento" | "riesgo";
export type FinalSituation = "promovido" | "repitente";
export type CaseStatus = "en_analisis" | "pendiente_resolucion" | "resuelto";

export const REASON_LABEL: Record<PromotionReason, string> = {
  asistencia: "Asistencia inferior al 85%",
  rendimiento: "Incumplimiento de requisitos académicos",
  riesgo: "Riesgo en la continuidad de los aprendizajes",
};

export const SITUATION_LABEL: Record<FinalSituation, string> = { promovido: "Promovido/a", repitente: "Reprobado/a" };

export interface AcademicFacts {
  /** Promedio general anual (solo asignaturas que inciden en la promoción). */
  average: number | null;
  /** Asignaturas con promedio anual bajo 4,0. */
  failed: string[];
  /** Porcentaje de asistencia sin redondear a entero; null si no hay registros. */
  attendance: number | null;
}

export interface Evaluation {
  academic: "cumple" | "no_cumple" | "sin_datos";
  attendance: "cumple" | "bajo" | "sin_datos";
  reasons: PromotionReason[];
}

/** Artículo 10 del Decreto 67 (y 17 del Reglamento). */
export function evaluatePromotion({ average, failed, attendance }: AcademicFacts): Evaluation {
  const academic =
    average === null ? "sin_datos" : failed.length === 0 || (failed.length === 1 && average >= 4.5) || (failed.length === 2 && average >= 5) ? "cumple" : "no_cumple";
  const attendanceState = attendance === null ? "sin_datos" : attendance >= ATTENDANCE_MINIMUM ? "cumple" : "bajo";
  const reasons: PromotionReason[] = [];
  if (attendanceState === "bajo") reasons.push("asistencia");
  if (academic === "no_cumple") reasons.push("rendimiento");
  return { academic, attendance: attendanceState, reasons };
}

/** El porcentaje impreso nunca debe aparentar que cumple cuando no cumple (84,6% no es "85%"). */
export function formatAttendance(rate: number | null): string {
  if (rate === null) return "Sin información";
  const hides = rate < ATTENDANCE_MINIMUM && Math.round(rate) >= ATTENDANCE_MINIMUM;
  return `${hides ? rate.toFixed(1).replace(".", ",") : rate.toFixed(0)} %`;
}

// ---------------------------------------------------------------------------
// Estado de seguimiento (interno; no es la situación final)
// ---------------------------------------------------------------------------
export type FollowUpState =
  | "cumple"
  | "pendiente_antecedentes"
  | "analisis_asistencia"
  | "analisis_rendimiento"
  | "analisis_ambos"
  | "analisis_riesgo"
  | "verificar_respaldo"
  | "en_analisis"
  | "pendiente_resolucion"
  | "promocion_fundada"
  | "repitencia_fundada"
  | "confirmada";

export type FollowUpColor = "verde" | "amarillo" | "naranjo" | "rojo" | "azul";

export const FOLLOW_UP: Record<FollowUpState, { label: string; color: FollowUpColor }> = {
  cumple: { label: "Cumple requisitos de promoción", color: "verde" },
  confirmada: { label: "Situación final confirmada", color: "verde" },
  pendiente_antecedentes: { label: "Antecedentes pendientes", color: "naranjo" },
  analisis_asistencia: { label: "Requiere análisis por asistencia inferior al 85%", color: "amarillo" },
  analisis_rendimiento: { label: "Requiere análisis por rendimiento académico", color: "amarillo" },
  analisis_ambos: { label: "Requiere análisis por asistencia y rendimiento académico", color: "amarillo" },
  analisis_riesgo: { label: "Requiere análisis por riesgo en la continuidad de los aprendizajes", color: "amarillo" },
  verificar_respaldo: { label: "Situación registrada sin respaldo: verificar", color: "rojo" },
  en_analisis: { label: "En proceso de análisis", color: "amarillo" },
  pendiente_resolucion: { label: "Pendiente de resolución", color: "rojo" },
  promocion_fundada: { label: "Promoción autorizada conforme al Decreto 67", color: "azul" },
  repitencia_fundada: { label: "Repitencia mediante decisión fundada", color: "azul" },
};

export interface FollowUpInput {
  evaluation: Evaluation;
  /** Faltan notas de algún semestre. */
  incomplete: boolean;
  result: FinalSituation | null;
  caseStatus: CaseStatus | null;
  caseReasons: PromotionReason[];
  decision: FinalSituation | null;
}

export function followUpState({ evaluation, incomplete, result, caseStatus, caseReasons, decision }: FollowUpInput): FollowUpState {
  if (caseStatus === "resuelto") return decision === "repitente" ? "repitencia_fundada" : "promocion_fundada";
  if (caseStatus === "pendiente_resolucion") return "pendiente_resolucion";
  if (caseStatus === "en_analisis") return caseReasons.length === 1 && caseReasons[0] === "riesgo" ? "analisis_riesgo" : "en_analisis";
  const { reasons } = evaluation;
  if (result && (reasons.length > 0 || result === "repitente")) return "verificar_respaldo";
  if (reasons.length === 2) return "analisis_ambos";
  if (reasons[0] === "asistencia") return "analisis_asistencia";
  if (reasons[0] === "rendimiento") return "analisis_rendimiento";
  if (result) return "confirmada";
  return incomplete || evaluation.academic === "sin_datos" || evaluation.attendance === "sin_datos" ? "pendiente_antecedentes" : "cumple";
}

/**
 * ¿Puede emitirse el Informe de Cierre definitivo? Devuelve el motivo del
 * bloqueo, o null si puede. Un expediente exige resolución confirmada; sin
 * expediente solo se emite la promoción regular.
 */
export function closureBlock(input: FollowUpInput): string | null {
  if (!input.result) return "Falta registrar la situación final";
  if (input.caseStatus) {
    return input.caseStatus === "resuelto" && input.result === input.decision ? null : "El análisis de promoción está pendiente de resolución";
  }
  if (input.evaluation.reasons.length > 0) return "Requiere análisis y resolución fundada (Decreto 67)";
  if (input.result === "repitente") return "La repitencia requiere análisis y resolución fundada (artículo 11)";
  return null;
}

// ---------------------------------------------------------------------------
// Reglamento: referencias que cambian con cada versión
// ---------------------------------------------------------------------------
export interface RegulationRefs {
  requisitos: string;
  parvularia: string;
  analisis: string;
  acompanamiento: string;
  certificacion: string;
  asistencia: string;
}

export const REF_LABEL: Record<keyof RegulationRefs, string> = {
  requisitos: "Requisitos de promoción",
  parvularia: "Promoción en Educación Parvularia",
  analisis: "Análisis de promoción o repitencia",
  acompanamiento: "Acompañamiento pedagógico y socioemocional",
  certificacion: "Certificación de estudios",
  asistencia: "Asistencia inferior al 85% y procedimiento",
};

/** Versión agosto 2025. Cada versión guarda las suyas en la base de datos. */
export const DEFAULT_REFS: RegulationRefs = {
  requisitos: "17",
  parvularia: "18",
  analisis: "19",
  acompanamiento: "20",
  certificacion: "21",
  asistencia: "24, letras K y O",
};

// ---------------------------------------------------------------------------
// Texto que ve la familia en el Informe de Cierre (sin antecedentes reservados)
// ---------------------------------------------------------------------------
export interface Foundation {
  title: string;
  modality: string;
  basis: string;
  text: string;
}

/** Textos del Informe de Cierre que Dirección puede cambiar en la plataforma. */
export const TEXT_BLOCKS = {
  asistencia: "Promoción con asistencia inferior al 85%",
  analisis: "Promoción tras análisis (rendimiento o riesgo)",
  repitencia: "Repitencia",
} as const;
export type TextBlock = keyof typeof TEXT_BLOCKS;
export type PromotionTexts = Partial<Record<TextBlock, Foundation>> & { confirmation?: string };
/** Topes para que el Informe de Cierre siga cabiendo en una página. */
export const TEXT_LIMITS = { title: 60, text: 420, modality: 80, basis: 160, confirmation: 250 } as const;

export function defaultBlocks(refs: RegulationRefs): Record<TextBlock, Foundation> {
  return {
    asistencia: promotionFoundation("promovido", ["asistencia"], refs),
    analisis: promotionFoundation("promovido", ["riesgo"], refs),
    repitencia: promotionFoundation("repitente", [], refs),
  };
}

export function promotionFoundation(
  decision: FinalSituation,
  reasons: PromotionReason[],
  refs: RegulationRefs,
  finishesBasic = false,
  texts: PromotionTexts = {}
): Foundation {
  const block: TextBlock = decision === "repitente" ? "repitencia" : reasons.includes("asistencia") ? "asistencia" : "analisis";
  const custom = texts[block];
  if (custom?.text?.trim()) {
    // En 8° no existe "curso siguiente" en el establecimiento.
    return finishesBasic && block === "asistencia" ? { ...custom, text: custom.text.replace("al curso siguiente", "concluyendo la Enseñanza Básica") } : custom;
  }
  const regulation = "del Reglamento de Evaluación y Promoción Escolar del establecimiento";
  if (decision === "repitente") {
    return {
      title: "FUNDAMENTO DE LA SITUACIÓN FINAL",
      modality: "Decisión fundada tras análisis individual",
      basis: `Artículo 11 del Decreto N.º 67/2018 y artículo ${refs.analisis} ${regulation}`,
      text: "La situación final del estudiante ha sido determinada mediante un proceso de análisis individual, conforme a lo establecido en el artículo 11 del Decreto N.º 67 de 2018 del Ministerio de Educación.",
    };
  }
  const title = "FUNDAMENTO DE LA PROMOCIÓN ESCOLAR";
  if (reasons.includes("asistencia")) {
    // Observación institucional aprobada (en 8° no existe "curso siguiente" en el establecimiento).
    const destination = finishesBasic ? "concluyendo la Enseñanza Básica" : "al curso siguiente";
    return {
      title: "OBSERVACIÓN",
      modality: "",
      basis: "",
      text: `El estudiante es promovido ${destination} con un porcentaje de asistencia inferior al 85%, mediante decisión fundada de Dirección y la Unidad Técnico-Pedagógica, conforme a lo establecido en el Decreto N.º 67/2018 del Ministerio de Educación y al Reglamento de Evaluación y Promoción Escolar del establecimiento.`,
    };
  }
  return {
    title,
    modality: "Promoción mediante decisión fundada",
    basis: `Artículo 11 del Decreto N.º 67/2018 y artículo ${refs.analisis} ${regulation}`,
    text: "La situación final de promoción del estudiante ha sido determinada mediante un proceso de análisis individual, considerando antecedentes pedagógicos y socioemocionales, conforme a lo establecido en el artículo 11 del Decreto N.º 67 de 2018 del Ministerio de Educación.",
  };
}

export const RECOMMENDATION_OPTIONS = [
  "Se recomienda fortalecer la asistencia regular a clases, favoreciendo la continuidad del proceso educativo y el desarrollo integral del estudiante.",
  "Se recomienda consolidar hábitos de estudio, con horarios y un espacio estable para las tareas.",
  "Se recomienda reforzar los aprendizajes del año para favorecer su continuidad en el curso siguiente.",
  "Se recomienda participar en las instancias de acompañamiento pedagógico que ofrezca el establecimiento.",
  "Se recomienda mantener una comunicación frecuente entre la familia y el profesor o profesora jefe.",
  "Se recomienda promover la autonomía en la organización de materiales y responsabilidades escolares.",
];

// ---------------------------------------------------------------------------
// Informe individual: una sola definición para el formulario y el PDF
// ---------------------------------------------------------------------------
export const ATTENDANCE_CAUSES = [
  { value: "enfermedad", label: "Enfermedad acreditada mediante certificado médico." },
  { value: "familia", label: "Problemas familiares graves debidamente acreditados." },
  { value: "ingreso_tardio", label: "Ingreso tardío al establecimiento." },
  { value: "otros", label: "Otros antecedentes que requieran análisis individual." },
  { value: "pendiente", label: "Antecedentes pendientes de verificación." },
];

export interface CaseField {
  key: string;
  label: string;
  type?: "date" | "short";
  /** Obligatorio para confirmar la resolución. */
  required?: boolean;
  /** Obligatorio solo cuando el motivo incluye asistencia (consulta al Consejo, artículo 10). */
  requiredForAttendance?: boolean;
}

export const CASE_SECTIONS: { id: string; title: string; help?: string; fields: CaseField[] }[] = [
  {
    id: "asistencia",
    title: "Antecedentes de asistencia",
    help: "Los certificados no modifican el porcentaje real de asistencia.",
    fields: [
      { key: "motivos", label: "Motivos de las inasistencias" },
      { key: "justificaciones", label: "Justificaciones presentadas" },
      { key: "documentos", label: "Antecedentes documentales" },
      { key: "gestiones", label: "Gestiones realizadas por el establecimiento" },
      { key: "entrevistas", label: "Entrevistas con el apoderado/a" },
      { key: "seguimiento", label: "Acciones de seguimiento" },
    ],
  },
  {
    id: "progreso",
    title: "Progreso de los aprendizajes",
    fields: [
      { key: "progreso", label: "Progreso del estudiante durante el año", required: true },
      { key: "evidencias", label: "Evidencias consideradas (evaluaciones, diagnóstico, DIA, seguimiento, intervenciones)" },
    ],
  },
  {
    id: "brechas",
    title: "Brechas de aprendizaje",
    fields: [
      { key: "logrados", label: "Aprendizajes logrados" },
      { key: "por_fortalecer", label: "Aprendizajes que requieren fortalecimiento" },
      { key: "brecha", label: "Brecha respecto del grupo curso", required: true },
      { key: "consecuencias", label: "Consecuencias para el siguiente nivel", required: true },
      { key: "continuidad", label: "Posibilidades de continuidad de los aprendizajes" },
    ],
  },
  {
    id: "socioemocional",
    title: "Consideraciones socioemocionales",
    help: "Reservado. Fundamente cuál de los dos cursos es más adecuado para su bienestar y desarrollo integral.",
    fields: [{ key: "socioemocional", label: "Análisis socioemocional", required: true }],
  },
  {
    id: "perspectivas",
    title: "Perspectiva del estudiante y del apoderado/a",
    help: "Si no fue posible consultar, registre las gestiones realizadas.",
    fields: [
      { key: "perspectiva_estudiante", label: "Perspectiva del estudiante", required: true },
      { key: "perspectiva_apoderado", label: "Perspectiva del padre, madre o apoderado/a", required: true },
      { key: "fecha_consulta", label: "Fecha de la entrevista o consulta", type: "date", required: true },
      { key: "antecedentes_consulta", label: "Antecedentes relevantes para la decisión" },
    ],
  },
  {
    id: "apoyos",
    title: "Apoyos recibidos e información a la familia",
    fields: [
      { key: "apoyos_recibidos", label: "Apoyos que recibió el estudiante durante el año", required: true },
      { key: "familia_informada", label: "Cómo se informó e involucró a la familia", required: true },
    ],
  },
  {
    id: "consejo",
    title: "Consulta al Consejo de Profesores",
    help: "Es una consulta: la opinión del Consejo no es una autorización vinculante.",
    fields: [
      { key: "consejo_fecha", label: "Fecha de realización", type: "date", requiredForAttendance: true },
      { key: "consejo_acta", label: "Número o referencia del acta", type: "short", requiredForAttendance: true },
      { key: "consejo_participantes", label: "Profesionales participantes", requiredForAttendance: true },
      { key: "consejo_antecedentes", label: "Principales antecedentes analizados" },
      { key: "consejo_opinion", label: "Opinión o recomendación del Consejo", requiredForAttendance: true },
    ],
  },
];

export const ACCOMPANIMENT_FIELDS: CaseField[] = [
  { key: "areas", label: "Áreas de aprendizaje y socioemocionales que requieren apoyo" },
  { key: "objetivos", label: "Objetivos del acompañamiento", required: true },
  { key: "acciones", label: "Acciones pedagógicas y socioemocionales", required: true },
  { key: "responsables", label: "Profesionales responsables", required: true },
  { key: "periodicidad", label: "Periodicidad", type: "short" },
  { key: "plazo", label: "Plazo", type: "short" },
  { key: "indicadores", label: "Indicadores de seguimiento" },
  { key: "revision", label: "Fecha de revisión", type: "date" },
];

export const ACCOMPANIMENT_COORDINATION = "Coordinan la Jefatura de UTP y la Encargada de Convivencia Educativa, con apoyo del profesor o profesora jefe.";

export const AUTHORIZATION_LABEL = { pendiente: "Pendiente de autorización", autorizado: "Autorizado por el apoderado/a", no_autorizado: "No autorizado por el apoderado/a" } as const;

export type Authorization = keyof typeof AUTHORIZATION_LABEL;

export type ContributionArea = "asistencia" | "pedagogico" | "pie" | "convivencia";

export const AREA_LABEL: Record<ContributionArea, string> = {
  asistencia: "Inspectoría General (asistencia)",
  pedagogico: "Profesor(a) jefe (antecedentes pedagógicos)",
  pie: "Equipo PIE",
  convivencia: "Convivencia Educativa",
};

// ---------------------------------------------------------------------------
// Resolución directa (cierre del año): informe breve o informe ya elaborado
// ---------------------------------------------------------------------------
export type ReportMode = "avanzado" | "simplificado" | "externo";
export type Resolution = FinalSituation | "pendiente";

export const RESOLUTION_LABEL: Record<Resolution, string> = {
  promovido: "Promoción autorizada conforme al Decreto 67",
  repitente: "Repitencia mediante decisión fundada",
  pendiente: "Pendiente de resolución",
};

export const SIMPLE_FIELDS: CaseField[] = [
  { key: "progreso", label: "Progreso de los aprendizajes" },
  { key: "brecha", label: "Brechas de aprendizaje y su incidencia en el curso siguiente" },
  { key: "socioemocional", label: "Consideraciones socioemocionales" },
  { key: "perspectiva", label: "Perspectiva del estudiante y de su apoderado/a" },
];

export const EXTERNAL_ATTESTATION =
  "Declaro que el informe adjunto corresponde a este estudiante, contiene los fundamentos de la decisión y las medidas de acompañamiento, y que el procedimiento descrito se realizó.";

/** Promover a quien no cumple un requisito pide una sola confirmación de quien resuelve. */
export const needsConfirmation = (reasons: PromotionReason[]) => reasons.includes("asistencia") || reasons.includes("rendimiento");

export const CONFIRMATION_TEXT = "Confirmo que Dirección y UTP analizaron el caso y resolvieron de forma fundada.";

/** Lo que falta para registrar la decisión (misma regla que valida la base de datos). */
export function missingForSimple(args: {
  resolution: Resolution | null;
  external: boolean;
  reasons: PromotionReason[];
  fields: Record<string, string>;
  foundations: string;
  accompaniment: string;
  hasFile: boolean;
  attested: boolean;
}): string[] {
  if (!args.resolution) return ["La decisión"];
  if (args.resolution === "pendiente") return [];
  const missing: string[] = [];
  const promoting = args.resolution === "promovido";
  if (promoting && needsConfirmation(args.reasons) && args.fields.confirmacion !== "si") missing.push("Marcar la confirmación");
  if (!promoting && args.reasons.includes("asistencia")) {
    if (!args.fields.consejo_fecha) missing.push("Fecha de la consulta al Consejo de Profesores");
    if (!args.fields.consejo_acta?.trim()) missing.push("Constancia de la consulta al Consejo de Profesores");
  }
  if (args.external) {
    if (!args.hasFile) missing.push("El informe adjunto");
    if (!args.attested) missing.push("La declaración sobre el informe adjunto");
    return missing;
  }
  // Al promover, el informe es opcional en la plataforma.
  if (promoting) return missing;
  for (const f of SIMPLE_FIELDS) if (!args.fields[f.key]?.trim()) missing.push(f.label);
  if (args.foundations.trim().length < 40) missing.push("Fundamento de la decisión");
  if (!args.accompaniment.trim()) missing.push("Medidas de acompañamiento");
  return missing;
}

/** Lo que falta para confirmar desde el análisis detallado. */
export function missingForResolution(args: {
  reasons: PromotionReason[];
  fields: Record<string, string>;
  decision: FinalSituation | null;
  foundations: string;
  accompaniment: Record<string, string>;
}): string[] {
  const missing: string[] = [];
  if (!args.decision) missing.push("La decisión (promoción o repitencia)");
  if (args.foundations.trim().length < 40) missing.push("Fundamentos pedagógicos de la decisión adoptada");
  for (const section of CASE_SECTIONS)
    for (const f of section.fields)
      if ((f.required || (f.requiredForAttendance && args.reasons.includes("asistencia"))) && !args.fields[f.key]?.trim()) missing.push(f.label);
  for (const f of ACCOMPANIMENT_FIELDS) if (f.required && !args.accompaniment[f.key]?.trim()) missing.push(`Acompañamiento: ${f.label}`);
  return missing;
}
