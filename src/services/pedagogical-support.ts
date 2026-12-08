import { createClient } from "@/lib/supabase/server";
import { fetchAllRows } from "@/lib/supabase/fetch-all";
import type { StudentSupportRow } from "@/types/database";

export interface StudentSupportWithRelations extends StudentSupportRow {
  students: { first_names: string; last_names: string } | null;
  subjects: { name: string } | null;
  responsible: { full_name: string } | null;
}

export async function listSupportRecords(filters?: {
  status?: StudentSupportRow["status"];
  category?: string;
  studentId?: string;
  year?: number;
}): Promise<StudentSupportWithRelations[]> {
  const supabase = await createClient();
  let query = supabase
    .from("student_support")
    .select("*, students(first_names, last_names), subjects(name), responsible:profiles!student_support_responsible_id_fkey(full_name)")
    .order("event_date", { ascending: false });

  if (filters?.status) query = query.eq("status", filters.status);
  if (filters?.category) query = query.eq("category", filters.category);
  if (filters?.studentId) query = query.eq("student_id", filters.studentId);
  if (filters?.year) query = query.gte("event_date", `${filters.year}-01-01`).lte("event_date", `${filters.year}-12-31`);

  const { data } = await query;
  return (data as unknown as StudentSupportWithRelations[]) ?? [];
}

export async function getSupportRecord(id: string): Promise<StudentSupportWithRelations | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("student_support")
    .select("*, students(first_names, last_names), subjects(name), responsible:profiles!student_support_responsible_id_fkey(full_name)")
    .eq("id", id)
    .maybeSingle();
  return data as unknown as StudentSupportWithRelations | null;
}

/** Cuántos registros de seguimiento tiene cada estudiante en el año (lee todas las páginas). */
export async function getFollowUpCounts(year: number): Promise<Map<string, number>> {
  const supabase = await createClient();
  const rows = await fetchAllRows((from, to) =>
    supabase.from("student_support").select("student_id").gte("event_date", `${year}-01-01`).lte("event_date", `${year}-12-31`).order("id").range(from, to)
  );
  const counts = new Map<string, number>();
  for (const r of rows) counts.set(r.student_id, (counts.get(r.student_id) ?? 0) + 1);
  return counts;
}
