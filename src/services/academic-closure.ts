import { createClient } from "@/lib/supabase/server";
import type { YearEndStatus } from "@/types/database";

/** Situación final registrada oficialmente (tabla year_end_results) de los estudiantes indicados. */
export async function getYearEndResults(academicYearId: string, studentIds: string[]): Promise<Map<string, YearEndStatus>> {
  if (studentIds.length === 0) return new Map();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("year_end_results")
    .select("student_id, status")
    .eq("academic_year_id", academicYearId)
    .in("student_id", studentIds);
  // Nunca tratar un error como "sin registro": se emitiría o se pisaría información equivocada.
  if (error) throw new Error(`No se pudo leer la situación final: ${error.message}`);
  return new Map((data ?? []).map((r) => [r.student_id, r.status]));
}

/** Observaciones del Informe Semestral de los estudiantes indicados. */
export async function getSemesterNotes(periodId: string, studentIds: string[]): Promise<Map<string, string>> {
  if (studentIds.length === 0) return new Map();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("semester_report_notes")
    .select("student_id, observation")
    .eq("period_id", periodId)
    .in("student_id", studentIds);
  if (error) throw new Error(`No se pudieron leer las observaciones: ${error.message}`);
  return new Map((data ?? []).map((r) => [r.student_id, r.observation]));
}
