import { createClient } from "@/lib/supabase/server";
import { MEALS_FROM_YEAR, emptyMeals, type MealsData } from "@/lib/meals";

type MealsRow = { breakfast: string | null; lunch: string | null; special_need: string | null; special_need_detail: string | null };

function toMeals(row: MealsRow | null): MealsData {
  if (!row) return emptyMeals();
  return {
    breakfast: (row.breakfast ?? "") as MealsData["breakfast"],
    lunch: (row.lunch ?? "") as MealsData["lunch"],
    special_need: (row.special_need ?? "") as MealsData["special_need"],
    special_need_detail: row.special_need_detail ?? "",
  };
}

/** Alimentación de una matrícula. Sin registro es "sin información" (vacío); `null` si no se pudo leer o no hay permiso. */
export async function getEnrollmentMeals(enrollmentId: string): Promise<MealsData | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("enrollment_school_meals")
    .select("breakfast, lunch, special_need, special_need_detail")
    .eq("enrollment_id", enrollmentId)
    .maybeSingle();
  if (error) {
    console.error("[alimentacion] no se pudo leer", error.message);
    return null;
  }
  return toMeals(data as MealsRow | null);
}

/** Alimentación de cada matrícula de un estudiante desde 2027, la más reciente primero. */
export async function listMealsSituations(studentId: string): Promise<{ enrollmentId: string; year: number; meals: MealsData }[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("enrollments").select("id, academic_years(year)").eq("student_id", studentId);
  const enrollments = ((data ?? []) as unknown as { id: string; academic_years: { year: number } | null }[])
    .map((e) => ({ enrollmentId: e.id, year: e.academic_years?.year ?? 0 }))
    .filter((e) => e.year >= MEALS_FROM_YEAR)
    .sort((a, b) => b.year - a.year);
  const rows = await Promise.all(enrollments.map(async (e) => ({ ...e, meals: await getEnrollmentMeals(e.enrollmentId) })));
  return rows.filter((r): r is typeof r & { meals: MealsData } => r.meals !== null);
}
