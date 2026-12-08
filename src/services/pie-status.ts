import { createClient } from "@/lib/supabase/server";
import { PIE_FROM_YEAR, type PieStatus } from "@/lib/pie";
import { levelSortIndex } from "@/services/courses";

export async function getPieBackground(studentId: string, year: number): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("pie_background", { p_student_id: studentId, p_year: year });
  if (error) console.error("[pie] no se pudo leer el antecedente", error.message);
  return data ?? null;
}

/** Situación registrada en una matrícula. Sin registro equivale a pendiente; `null` si no se pudo leer. */
export async function getEnrollmentPieStatus(enrollmentId: string): Promise<PieStatus | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("enrollment_pie_status").select("status").eq("enrollment_id", enrollmentId).maybeSingle();
  if (error) {
    console.error("[pie] no se pudo leer la situación", error.message);
    return null;
  }
  return data?.status ?? "pendiente";
}

/** Apoyos y situación PIE de cada matrícula de un estudiante (desde 2027), con el antecedente del año anterior. */
export async function listPieSituations(studentId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("enrollments").select("id, support_coordination, academic_years(year)").eq("student_id", studentId);
  const enrollments = ((data ?? []) as unknown as { id: string; support_coordination: string | null; academic_years: { year: number } | null }[])
    .map((e) => ({ enrollmentId: e.id, year: e.academic_years?.year ?? 0, support: e.support_coordination ?? "" }))
    .filter((e) => e.year >= PIE_FROM_YEAR)
    .sort((a, b) => b.year - a.year);

  const rows = await Promise.all(
    enrollments.map(async (e) => ({
      ...e,
      status: await getEnrollmentPieStatus(e.enrollmentId),
      background: await getPieBackground(studentId, e.year),
    }))
  );
  return rows.filter((r): r is typeof r & { status: PieStatus } => r.status !== null);
}

export interface PieEnrollment {
  enrollmentId: string;
  studentId: string;
  name: string;
  courseId: string;
  course: string;
  support: string;
  status: PieStatus;
  background: string | null;
}

/** Nómina de coordinación PIE de un año; `null` si la base no la entregó. */
export async function listPieEnrollments(academicYearId: string): Promise<PieEnrollment[] | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("pie_enrollment_overview", { p_academic_year_id: academicYearId });
  if (error) {
    console.error("[pie] no se pudo leer la nómina", error.message);
    return null;
  }
  return (data ?? [])
    .map((r) => ({
      enrollmentId: r.enrollment_id,
      studentId: r.student_id,
      name: `${r.last_names}, ${r.first_names}`,
      courseId: r.course_id,
      course: `${r.course_level} ${r.course_letter ?? ""}`.trim(),
      level: r.course_level,
      support: r.support_coordination ?? "",
      status: r.pie_status,
      background: r.previous_status,
    }))
    .sort((a, b) => levelSortIndex(a.level) - levelSortIndex(b.level) || a.course.localeCompare(b.course, "es") || a.name.localeCompare(b.name, "es"));
}
