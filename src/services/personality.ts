import { createClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/features/auth/session";
import { isEnsenanzaBasica } from "@/lib/pdf/academic-certificate-wording";
import { levelSortIndex } from "@/services/courses";
import { PERSONALITY_INDICATOR_KEYS, PERSONALITY_TOTAL } from "@/config/personality";
import type { PersonalityReportRow, PersonalityValue } from "@/types/database";

/** Ven todos los cursos. El resto, solo aquellos donde es Profesor(a) Jefe. */
const BROAD_READ_ROLES = ["director", "utp", "superadmin", "administrativo"];
/** Registran en cualquier curso (igual que la RLS de 0060). */
const BROAD_WRITE_ROLES = ["director", "utp", "superadmin"];

export interface PersonalityCourseCard {
  id: string;
  label: string;
  matricula: number;
}

export interface PersonalityCourse {
  id: string;
  level: string;
  letter: string;
  label: string;
  canRead: boolean;
  canWrite: boolean;
}

/** Curso de 1° a 8° Básico con los permisos del usuario actual sobre sus informes. null si no existe o no es de Básica. */
export async function getPersonalityCourse(courseId: string, academicYearId: string): Promise<PersonalityCourse | null> {
  const supabase = await createClient();
  const [{ data: course }, session] = await Promise.all([
    supabase.from("courses").select("id, level, letter, homeroom_teacher_id").eq("id", courseId).eq("academic_year_id", academicYearId).maybeSingle(),
    getSessionContext(),
  ]);
  if (!course || !isEnsenanzaBasica(course.level)) return null;
  const roles: string[] = session?.roles ?? [];
  const isHomeroom = Boolean(session) && course.homeroom_teacher_id === session!.userId;
  return {
    id: course.id,
    level: course.level,
    letter: course.letter,
    label: `${course.level} ${course.letter}`.trim(),
    canRead: isHomeroom || roles.some((r) => BROAD_READ_ROLES.includes(r)),
    canWrite: isHomeroom || roles.some((r) => BROAD_WRITE_ROLES.includes(r)),
  };
}

/** Cursos de Básica del año que el usuario puede ver. */
export async function listPersonalityCourses(academicYearId: string): Promise<PersonalityCourseCard[]> {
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
    .filter((c) => isEnsenanzaBasica(c.level) && (broad || c.homeroom_teacher_id === session.userId))
    .sort((a, b) => levelSortIndex(a.level) - levelSortIndex(b.level) || a.letter.localeCompare(b.letter))
    .map((c) => ({ id: c.id, label: `${c.level} ${c.letter}`.trim(), matricula: matricula.get(c.id) ?? 0 }));
}

export interface PersonalityReportData {
  studentId: string;
  studentName: string;
  studentRun: string;
  courseId: string;
  level: string;
  letter: string;
  courseLabel: string;
  year: number;
  semester: 1 | 2;
  ratings: Record<string, PersonalityValue>;
  observations: string | null;
}

/** Informe de TODOS los estudiantes con matrícula activa del curso para un semestre (nómina e impresión masiva). */
export async function getPersonalityCourseReports(courseId: string, academicYearId: string, semester: 1 | 2): Promise<PersonalityReportData[]> {
  const supabase = await createClient();
  const [{ data: course }, { data: year }, { data: enrollments, error: enrollmentsError }] = await Promise.all([
    supabase.from("courses").select("id, level, letter").eq("id", courseId).maybeSingle(),
    supabase.from("academic_years").select("year").eq("id", academicYearId).maybeSingle(),
    supabase
      .from("enrollments")
      .select("student_id, students(id, first_names, last_names, run)")
      .eq("course_id", courseId)
      .eq("academic_year_id", academicYearId)
      .eq("status", "activa"),
  ]);
  if (enrollmentsError) throw new Error(`No se pudo leer la nómina del curso: ${enrollmentsError.message}`);
  if (!course || !isEnsenanzaBasica(course.level)) return [];

  type Join = { students: { id: string; first_names: string; last_names: string; run: string } | null };
  const students = ((enrollments ?? []) as unknown as Join[]).flatMap((e) => (e.students ? [e.students] : []));
  students.sort((a, b) => a.last_names.localeCompare(b.last_names, "es") || a.first_names.localeCompare(b.first_names, "es"));
  if (students.length === 0) return [];

  const { data: rows, error } = await supabase
    .from("personality_reports")
    .select("*")
    .eq("academic_year_id", academicYearId)
    .eq("semester", semester)
    .in("student_id", students.map((s) => s.id));
  // Nunca mostrar un informe "en blanco" porque la consulta falló: se confundiría con uno sin registrar.
  if (error) throw new Error(`No se pudieron leer los informes: ${error.message}`);

  const byStudent = new Map(((rows ?? []) as PersonalityReportRow[]).map((r) => [r.student_id, r]));
  return students.map((s) => ({
    studentId: s.id,
    studentName: `${s.first_names} ${s.last_names}`,
    studentRun: s.run,
    courseId,
    level: course.level,
    letter: course.letter,
    courseLabel: `${course.level} ${course.letter}`.trim(),
    year: year?.year ?? new Date().getFullYear(),
    semester,
    ratings: byStudent.get(s.id)?.ratings ?? {},
    observations: byStudent.get(s.id)?.observations ?? null,
  }));
}

/** Avance del registro de un informe (para la nómina). */
export function personalityProgress(report: PersonalityReportData) {
  return {
    filled: PERSONALITY_INDICATOR_KEYS.filter((k) => report.ratings[k]).length,
    total: PERSONALITY_TOTAL,
    hasObservations: Boolean(report.observations?.trim()),
  };
}
