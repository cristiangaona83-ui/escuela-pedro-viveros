import { createClient } from "@/lib/supabase/server";
import type { PsychologistReportRow, PsychologistReportTypeRow } from "@/types/database";

export async function listReportTypes(): Promise<PsychologistReportTypeRow[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("psychologist_report_types").select("*").eq("active", true).order("order_index");
  return data ?? [];
}

export type PsychologistReportListItem = PsychologistReportRow & {
  type_label: string;
  student_name: string;
  professional_name: string;
  case_folio: string | null;
};

async function enrichReports(rows: unknown[]): Promise<PsychologistReportListItem[]> {
  type Row = PsychologistReportRow & {
    report_type: { label: string } | null;
    student: { first_names: string; last_names: string } | null;
    professional: { full_name: string } | null;
    case: { folio: string } | null;
  };
  return (rows as Row[]).map((r) => ({
    ...r,
    type_label: r.report_type?.label ?? "—",
    student_name: r.student ? `${r.student.last_names}, ${r.student.first_names}` : "—",
    professional_name: r.professional?.full_name ?? "—",
    case_folio: r.case?.folio ?? null,
  }));
}

const REPORT_SELECT =
  "*, report_type:psychologist_report_types(label), student:students(first_names, last_names), professional:profiles!psychologist_reports_professional_id_fkey(full_name), case:convivencia_cases(folio)";

/** Informes del profesional autenticado (RLS ya limita a professional_id = auth.uid() para psicologo). */
export async function listMyReports(): Promise<PsychologistReportListItem[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("psychologist_reports").select(REPORT_SELECT).order("report_date", { ascending: false });
  return enrichReports(data ?? []);
}

/** Informes vinculados a un caso -- visibles para convivencia/director/superadmin (RLS: case_id is not null). */
export async function listReportsForCase(caseId: string): Promise<PsychologistReportListItem[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("psychologist_reports")
    .select(REPORT_SELECT)
    .eq("case_id", caseId)
    .order("report_date", { ascending: false });
  return enrichReports(data ?? []);
}

export async function getPsychologistReport(id: string): Promise<PsychologistReportListItem | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("psychologist_reports").select(REPORT_SELECT).eq("id", id).maybeSingle();
  if (!data) return null;
  const [item] = await enrichReports([data]);
  return item ?? null;
}
