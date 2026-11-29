import { createClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/features/auth/session";
import { parvulariaLevelOf } from "@/config/parvularia";
import { levelSortIndex } from "@/services/courses";
import { earlyIndicatorIds, earlyReportSections, type EarlySectionView } from "@/lib/early-personality";
import type {
  EarlyPersonalityGroupRow,
  EarlyPersonalityIndicatorRow,
  EarlyPersonalityPeriod,
  EarlyPersonalityReportRow,
  ParvulariaLevel,
} from "@/types/database";

/** Ven todos los cursos. El resto, solo aquellos donde es la educadora a cargo (profesora jefe). */
const BROAD_READ_ROLES = ["director", "utp", "superadmin", "administrativo"];
/** Registran en cualquier curso (igual que la RLS de 0061). */
const BROAD_WRITE_ROLES = ["director", "utp", "superadmin"];

export interface EarlyCourse {
  id: string;
  level: ParvulariaLevel;
  label: string;
  canRead: boolean;
  canWrite: boolean;
}

export async function getEarlyCourse(courseId: string, academicYearId: string): Promise<EarlyCourse | null> {
  const supabase = await createClient();
  const [{ data: course }, session] = await Promise.all([
    supabase.from("courses").select("id, level, letter, homeroom_teacher_id").eq("id", courseId).eq("academic_year_id", academicYearId).maybeSingle(),
    getSessionContext(),
  ]);
  const level = course ? parvulariaLevelOf(course.level) : null;
  if (!course || !level) return null;
  const roles: string[] = session?.roles ?? [];
  const isHomeroom = Boolean(session) && course.homeroom_teacher_id === session!.userId;
  return {
    id: course.id,
    level,
    label: `${course.level} ${course.letter}`.trim(),
    canRead: isHomeroom || roles.some((r) => BROAD_READ_ROLES.includes(r)),
    canWrite: isHomeroom || roles.some((r) => BROAD_WRITE_ROLES.includes(r)),
  };
}

/** Cursos de Prekínder/Kínder del año cuyo Informe de Personalidad puede ver el usuario. */
export async function listEarlyCourses(academicYearId: string): Promise<{ id: string; label: string; matricula: number }[]> {
  const supabase = await createClient();
  const [{ data: courses }, { data: enrollments }, session] = await Promise.all([
    supabase.from("courses").select("id, level, letter, homeroom_teacher_id").eq("academic_year_id", academicYearId).eq("active", true),
    supabase.from("enrollments").select("course_id").eq("academic_year_id", academicYearId).eq("status", "activa"),
    getSessionContext(),
  ]);
  if (!session) return [];
  const broad = session.roles.some((r) => BROAD_READ_ROLES.includes(r));

  const matricula = new Map<string, number>();
  for (const e of enrollments ?? []) matricula.set(e.course_id, (matricula.get(e.course_id) ?? 0) + 1);

  return (courses ?? [])
    .filter((c) => parvulariaLevelOf(c.level) && (broad || c.homeroom_teacher_id === session.userId))
    .sort((a, b) => levelSortIndex(parvulariaLevelOf(a.level)!) - levelSortIndex(parvulariaLevelOf(b.level)!) || a.letter.localeCompare(b.letter))
    .map((c) => ({ id: c.id, label: `${c.level} ${c.letter}`.trim(), matricula: matricula.get(c.id) ?? 0 }));
}

/** Catálogo completo (incluidos los desactivados). */
export async function getEarlyCatalog(): Promise<{ groups: EarlyPersonalityGroupRow[]; indicators: EarlyPersonalityIndicatorRow[] }> {
  const supabase = await createClient();
  const [groups, indicators] = await Promise.all([
    supabase.from("early_personality_groups").select("*").order("sort_order", { ascending: true }),
    supabase.from("early_personality_indicators").select("*").order("sort_order", { ascending: true }),
  ]);
  const error = groups.error ?? indicators.error;
  if (error) throw new Error(`No se pudieron leer los indicadores: ${error.message}`);
  return {
    groups: (groups.data ?? []) as EarlyPersonalityGroupRow[],
    indicators: (indicators.data ?? []) as EarlyPersonalityIndicatorRow[],
  };
}

export interface EarlyReportData {
  studentId: string;
  studentName: string;
  studentRun: string;
  birthDate: string | null;
  courseId: string;
  courseLabel: string;
  level: ParvulariaLevel;
  year: number;
  period: EarlyPersonalityPeriod;
  sections: EarlySectionView[];
  /** null si todavía no se registra nada en este período. */
  record: EarlyPersonalityReportRow | null;
}

/** Informe de TODOS los niños(as) con matrícula activa del curso para un período (nómina e impresión masiva). */
export async function getEarlyCourseReports(courseId: string, academicYearId: string, period: EarlyPersonalityPeriod): Promise<EarlyReportData[]> {
  const supabase = await createClient();
  const [{ data: course }, { data: year }, { data: enrollments, error: enrollmentsError }] = await Promise.all([
    supabase.from("courses").select("id, level, letter").eq("id", courseId).maybeSingle(),
    supabase.from("academic_years").select("year").eq("id", academicYearId).maybeSingle(),
    supabase
      .from("enrollments")
      .select("student_id, students(id, first_names, last_names, run, birth_date)")
      .eq("course_id", courseId)
      .eq("academic_year_id", academicYearId)
      .eq("status", "activa"),
  ]);
  if (enrollmentsError) throw new Error(`No se pudo leer la nómina del curso: ${enrollmentsError.message}`);
  const level = course ? parvulariaLevelOf(course.level) : null;
  if (!course || !level) return [];

  type Join = { students: { id: string; first_names: string; last_names: string; run: string; birth_date: string | null } | null };
  const students = ((enrollments ?? []) as unknown as Join[]).flatMap((e) => (e.students ? [e.students] : []));
  students.sort((a, b) => a.last_names.localeCompare(b.last_names, "es") || a.first_names.localeCompare(b.first_names, "es"));
  if (students.length === 0) return [];

  const [{ groups, indicators }, { data: rows, error }] = await Promise.all([
    getEarlyCatalog(),
    supabase
      .from("early_personality_reports")
      .select("*")
      .eq("academic_year_id", academicYearId)
      .eq("period", period)
      .in("student_id", students.map((s) => s.id)),
  ]);
  // Nunca mostrar un informe "en blanco" porque la consulta falló: se confundiría con uno sin registrar.
  if (error) throw new Error(`No se pudieron leer los informes: ${error.message}`);

  const byStudent = new Map(((rows ?? []) as EarlyPersonalityReportRow[]).map((r) => [r.student_id, r]));
  return students.map((s) => {
    const record = byStudent.get(s.id) ?? null;
    return {
      studentId: s.id,
      studentName: `${s.first_names} ${s.last_names}`,
      studentRun: s.run,
      birthDate: s.birth_date,
      courseId,
      courseLabel: `${course.level} ${course.letter}`.trim(),
      level,
      year: year?.year ?? new Date().getFullYear(),
      period,
      sections: earlyReportSections(groups, indicators, level, record?.ratings ?? {}, record?.group_observations ?? {}),
      record,
    };
  });
}

/** Avance del registro de un informe (para la nómina). */
export function earlyProgress(report: EarlyReportData) {
  const ids = earlyIndicatorIds(report.sections);
  return {
    filled: ids.filter((id) => report.record?.ratings[id]).length,
    total: ids.length,
    hasDescription: Boolean(report.record?.description?.trim()),
  };
}
