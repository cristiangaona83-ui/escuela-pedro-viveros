import { createClient } from "@/lib/supabase/server";
import { fetchAllRows } from "@/lib/supabase/fetch-all";
import { getCourseSubjectAverages, getStudentSubjectAverages, type StudentReportData } from "@/services/report-data";
import { levelSortIndex } from "@/services/courses";
import { isEnsenanzaBasica } from "@/lib/pdf/academic-certificate-wording";
import { DEFAULT_GRADING_CONFIG } from "@/config/grading";
import { SITE } from "@/config/site";
import {
  DEFAULT_REFS,
  closureBlock,
  evaluatePromotion,
  followUpState,
  promotionFoundation,
  PROMOTION_FROM_YEAR,
  type AcademicFacts,
  type ContributionArea,
  type Evaluation,
  type FinalSituation,
  type FollowUpInput,
  type FollowUpState,
  type Foundation,
  type PromotionTexts,
  type PromotionReason,
  type RegulationRefs,
} from "@/lib/promotion";
import type { PromotionAccompanimentRow, PromotionCaseRow } from "@/types/database";

export interface AttendanceSummary {
  rate: number | null;
  recorded: number;
  absent: number;
}

/** Mismo criterio de los informes: presente y atraso cuentan como asistido. */
async function courseAttendance(courseId: string, year: number): Promise<Map<string, AttendanceSummary>> {
  const supabase = await createClient();
  const rows = await fetchAllRows((from, to) =>
    supabase.from("attendance").select("student_id, status").eq("course_id", courseId).gte("date", `${year}-01-01`).lte("date", `${year}-12-31`).order("id").range(from, to)
  );
  const totals = new Map<string, { recorded: number; attended: number }>();
  for (const r of rows) {
    const t = totals.get(r.student_id) ?? { recorded: 0, attended: 0 };
    t.recorded += 1;
    if (r.status === "presente" || r.status === "atraso") t.attended += 1;
    totals.set(r.student_id, t);
  }
  return new Map(
    [...totals].map(([id, t]) => [id, { rate: Math.round((t.attended / t.recorded) * 1000) / 10, recorded: t.recorded, absent: t.recorded - t.attended }])
  );
}

export interface ClosureStatus {
  status: PromotionCaseRow["status"];
  decision: FinalSituation | null;
  reasons: PromotionCaseRow["reasons"];
  refs: Partial<RegulationRefs> | null;
}

export interface PromotionRow {
  studentId: string;
  name: string;
  run: string;
  courseId: string;
  course: string;
  courseLevel: string;
  report: StudentReportData;
  facts: AcademicFacts;
  attendance: AttendanceSummary;
  evaluation: Evaluation;
  incomplete: boolean;
  result: FinalSituation | null;
  /** Estado del expediente, sin antecedentes reservados (lo ve quien emite informes). */
  closure: ClosureStatus | null;
  /** Expediente completo: solo llega a Dirección y UTP (RLS). */
  case: PromotionCaseRow | null;
  accompaniment: PromotionAccompanimentRow | null;
  hasReport: boolean;
  followUp: FollowUpInput;
  state: FollowUpState;
  /** Motivo por el que no puede emitirse el cierre definitivo; null si puede. */
  block: string | null;
}

/** Antecedentes de todos los estudiantes de un curso de Básica. */
export async function getCoursePromotion(courseId: string, academicYearId: string, year: number): Promise<PromotionRow[]> {
  const reports = await getCourseSubjectAverages(courseId, academicYearId, undefined, { excludeTalleres: true });
  return buildRows(courseId, reports, academicYearId, year);
}

async function buildRows(courseId: string, reports: StudentReportData[], academicYearId: string, year: number): Promise<PromotionRow[]> {
  const supabase = await createClient();
  const [attendance, periods] = await Promise.all([
    courseAttendance(courseId, year),
    supabase.from("academic_periods").select("id").eq("academic_year_id", academicYearId),
  ]);
  if (reports.length === 0) return [];

  const ids = reports.map((r) => r.studentId);
  const [results, cases, closures] = await Promise.all([
    supabase.from("year_end_results").select("student_id, status").eq("academic_year_id", academicYearId).in("student_id", ids),
    supabase.from("promotion_cases").select("*").eq("academic_year_id", academicYearId).in("student_id", ids),
    supabase.rpc("promotion_closure_status", { p_year_id: academicYearId }),
  ]);
  // Un error nunca se trata como "sin registro": se emitiría un documento equivocado.
  if (results.error) throw new Error(`No se pudo leer la situación final: ${results.error.message}`);
  // Antes de aplicar la migración esto no existe: se avisa en vez de inventar.
  const caseError = cases.error ?? closures.error;
  if (caseError) throw new Error(`No se pudieron leer los expedientes de promoción: ${caseError.message}`);

  const caseRows = (cases.data ?? []) as PromotionCaseRow[];
  const caseIds = caseRows.map((c) => c.id);
  const [plans, files] = caseIds.length
    ? await Promise.all([
        supabase.from("promotion_accompaniments").select("*").in("case_id", caseIds),
        supabase.from("promotion_files").select("case_id").in("kind", ["informe", "externo"]).in("case_id", caseIds),
      ])
    : [{ data: [] }, { data: [] }];

  const resultOf = new Map((results.data ?? []).map((r) => [r.student_id, r.status as FinalSituation]));
  const caseOf = new Map(caseRows.map((c) => [c.student_id, c]));
  const planOf = new Map(((plans.data ?? []) as PromotionAccompanimentRow[]).map((p) => [p.case_id, p]));
  const withReport = new Set((files.data ?? []).map((f) => f.case_id));
  const closureOf = new Map<string, ClosureStatus>(
    (closures.data ?? []).map((c) => [c.student_id, { status: c.status, decision: c.decision, reasons: c.reasons, refs: c.regulation_refs }])
  );
  const periodCount = periods.data?.length ?? 0;

  return reports.map((report) => {
    const numeric = report.rows.filter((r) => !r.concept);
    const failed = numeric.filter((r) => r.average !== null && r.average < DEFAULT_GRADING_CONFIG.approvalMinimum).map((r) => r.subjectName);
    const summary = attendance.get(report.studentId) ?? { rate: null, recorded: 0, absent: 0 };
    const facts: AcademicFacts = { average: report.generalAverage, failed, attendance: summary.rate };
    const evaluation = evaluatePromotion(facts);
    const incomplete =
      numeric.length === 0 || numeric.some((r) => (r.periodAverages ?? []).filter((p) => p.average !== null).length < periodCount);
    const found = caseOf.get(report.studentId) ?? null;
    const result = resultOf.get(report.studentId) ?? null;
    const closure = closureOf.get(report.studentId) ?? null;
    const followUp: FollowUpInput = {
      evaluation,
      incomplete,
      result,
      caseStatus: closure?.status ?? null,
      caseReasons: closure?.reasons ?? [],
      decision: closure?.decision ?? null,
    };
    return {
      studentId: report.studentId,
      name: report.studentName,
      run: report.studentRun,
      courseId: report.courseId,
      course: report.courseLabel,
      courseLevel: report.courseLevel,
      report,
      facts,
      attendance: summary,
      evaluation,
      incomplete,
      result,
      closure,
      case: found,
      accompaniment: found ? (planOf.get(found.id) ?? null) : null,
      hasReport: found ? withReport.has(found.id) : false,
      followUp,
      state: followUpState(followUp),
      // Los años anteriores a la implementación conservan su comportamiento.
      block: year >= PROMOTION_FROM_YEAR ? closureBlock(followUp) : result ? null : "Falta registrar la situación final",
    };
  });
}

export async function listBasicCourses(academicYearId: string): Promise<{ id: string; label: string; level: string }[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("courses").select("id, level, letter").eq("academic_year_id", academicYearId).eq("active", true);
  return (data ?? [])
    .filter((c) => isEnsenanzaBasica(c.level))
    .sort((a, b) => levelSortIndex(a.level) - levelSortIndex(b.level) || a.letter.localeCompare(b.letter, "es"))
    .map((c) => ({ id: c.id, level: c.level, label: `${c.level} ${c.letter}`.trim() }));
}

export async function getStudentPromotion(studentId: string, academicYearId: string, year: number): Promise<PromotionRow | null> {
  const report = await getStudentSubjectAverages(studentId, academicYearId, undefined, { excludeTalleres: true });
  if (!report) return null;
  return (await buildRows(report.courseId, [report], academicYearId, year))[0] ?? null;
}

export interface Regulation {
  id: string;
  versionLabel: string;
  filePath: string | null;
  refs: RegulationRefs;
}

export async function getRegulations(): Promise<{ versions: Regulation[]; years: Map<number, string> }> {
  const supabase = await createClient();
  const [versions, years] = await Promise.all([
    supabase.from("evaluation_regulations").select("*").order("created_at"),
    supabase.from("evaluation_regulation_years").select("year, regulation_id"),
  ]);
  return {
    versions: (versions.data ?? []).map((r) => ({
      id: r.id,
      versionLabel: r.version_label,
      filePath: r.file_path,
      refs: { ...DEFAULT_REFS, ...(r.refs as Partial<RegulationRefs>) },
    })),
    years: new Map((years.data ?? []).map((y) => [y.year, y.regulation_id])),
  };
}

export async function getRegulationForYear(year: number): Promise<Regulation | null> {
  const { versions, years } = await getRegulations();
  return versions.find((v) => v.id === years.get(year)) ?? null;
}

/**
 * Texto para la familia: solo con resolución confirmada y con el Reglamento que
 * regía al confirmarla (un cambio posterior no altera documentos anteriores).
 */
export function foundationFor(row: PromotionRow, texts: PromotionTexts): Foundation | null {
  const c = row.closure;
  if (!c || c.status !== "resuelto" || !c.decision || row.block) return null;
  // Si hoy cumple la asistencia, la observación del 85% no corresponde.
  const reasons = row.evaluation.attendance === "cumple" ? c.reasons.filter((r) => r !== "asistencia") : c.reasons;
  return promotionFoundation(c.decision, reasons, { ...DEFAULT_REFS, ...c.refs }, row.courseLevel === "8° Básico", texts);
}

export async function getRecommendations(academicYearId: string, studentIds: string[]): Promise<Map<string, string>> {
  if (studentIds.length === 0) return new Map();
  const supabase = await createClient();
  const { data, error } = await supabase.from("year_end_recommendations").select("student_id, recommendation").eq("academic_year_id", academicYearId).in("student_id", studentIds);
  if (error) throw new Error(`No se pudieron leer las recomendaciones: ${error.message}`);
  return new Map((data ?? []).map((r) => [r.student_id, r.recommendation]));
}

/** Jefatura de UTP según el equipo directivo publicado en la plataforma. */
export async function getUtpHead(): Promise<{ name: string; title: string }> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("staff_section_memberships")
    .select("role_title, staff_members(full_name)")
    .eq("section", "directivo")
    .eq("active", true);
  const found = ((data ?? []) as unknown as { role_title: string; staff_members: { full_name: string } | null }[]).find((m) =>
    /utp|t[eé]cnic[oa]/i.test(m.role_title)
  );
  return found?.staff_members
    ? { name: found.staff_members.full_name, title: found.role_title }
    : { name: SITE.utpName, title: "Jefa de Unidad Técnico-Pedagógica" };
}

/** Antecedentes académicos tal como estaban al confirmar la resolución. */
export interface CaseSnapshot {
  reasons: PromotionReason[];
  studentName: string;
  studentRun: string;
  course: string;
  homeroom: string | null;
  rows: { subject: string; average: number | null; concept: boolean }[];
  average: number | null;
  failed: string[];
  attendance: AttendanceSummary;
}

export function snapshotOf(row: PromotionRow, homeroom: string | null): CaseSnapshot {
  return {
    reasons: [...new Set([...row.evaluation.reasons, ...(row.case?.reasons ?? [])])],
    studentName: row.name,
    studentRun: row.run,
    course: row.course,
    homeroom,
    rows: row.report.rows.map((r) => ({ subject: r.subjectName, average: r.average, concept: Boolean(r.concept) })),
    average: row.facts.average,
    failed: row.facts.failed,
    attendance: row.attendance,
  };
}

export interface CaseEntry {
  id: string;
  author: string;
  createdAt: string;
}

export interface CaseDetail {
  contributions: (CaseEntry & { area: ContributionArea; content: string })[];
  files: (CaseEntry & { kind: "respaldo" | "informe" | "externo"; label: string; path: string; folio: string | null; hash: string | null })[];
  versions: (CaseEntry & { action: string })[];
}

type Authored = { profiles: { full_name: string } | null };

/** Cada quien recibe solo lo que la RLS le permite ver. */
export async function getCaseDetail(caseId: string): Promise<CaseDetail> {
  const supabase = await createClient();
  const [contributions, files, versions] = await Promise.all([
    supabase.from("promotion_contributions").select("id, area, content, created_at, profiles(full_name)").eq("case_id", caseId).order("created_at"),
    supabase.from("promotion_files").select("id, kind, label, storage_path, folio, content_hash, created_at, profiles(full_name)").eq("case_id", caseId).order("created_at"),
    supabase.from("promotion_case_versions").select("id, action, changed_at, profiles(full_name)").eq("case_id", caseId).order("changed_at", { ascending: false }),
  ]);
  const error = contributions.error ?? files.error ?? versions.error;
  if (error) throw new Error(`No se pudo leer el expediente: ${error.message}`);
  const name = (r: unknown) => (r as Authored).profiles?.full_name ?? "—";
  return {
    contributions: (contributions.data ?? []).map((r) => ({ id: r.id, area: r.area, content: r.content, createdAt: r.created_at, author: name(r) })),
    files: (files.data ?? []).map((r) => ({
      id: r.id,
      kind: r.kind,
      label: r.label,
      path: r.storage_path,
      folio: r.folio,
      hash: r.content_hash,
      createdAt: r.created_at,
      author: name(r),
    })),
    versions: (versions.data ?? []).map((r) => ({ id: r.id, action: r.action, createdAt: r.changed_at, author: name(r) })),
  };
}
