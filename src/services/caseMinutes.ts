import { createClient } from "@/lib/supabase/server";
import type { CaseMinuteRow, CaseMinuteAttachmentRow } from "@/types/database";
import type { StudentName } from "@/services/convivencia";

export type CaseMinuteListItem = CaseMinuteRow & { responsible_name: string; created_by_name: string };

export async function listCaseMinutes(caseId: string, module?: "convivencia" | "inspectoria"): Promise<CaseMinuteListItem[]> {
  const supabase = await createClient();
  let query = supabase
    .from("case_minutes")
    .select("*, responsible:profiles!case_minutes_responsible_id_fkey(full_name), created_by_profile:profiles!case_minutes_created_by_fkey(full_name)")
    .eq("case_id", caseId)
    .order("occurred_on", { ascending: false });
  if (module) query = query.eq("module", module);
  const { data } = await query;
  type Row = CaseMinuteRow & { responsible: { full_name: string } | null; created_by_profile: { full_name: string } | null };
  return ((data ?? []) as unknown as Row[]).map((r) => ({
    ...r,
    responsible_name: r.responsible?.full_name ?? "—",
    created_by_name: r.created_by_profile?.full_name ?? "—",
  }));
}

export interface CaseMinuteDetail extends CaseMinuteListItem {
  case_folio: string;
  case_title: string;
  guardian_name: string | null;
  students: StudentName[];
  attachments: CaseMinuteAttachmentRow[];
}

export async function getCaseMinute(id: string): Promise<CaseMinuteDetail | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("case_minutes")
    .select(
      "*, responsible:profiles!case_minutes_responsible_id_fkey(full_name), created_by_profile:profiles!case_minutes_created_by_fkey(full_name), guardian:guardians(full_name), case:convivencia_cases(folio, title)"
    )
    .eq("id", id)
    .maybeSingle();
  if (!data) return null;

  type Row = CaseMinuteRow & {
    responsible: { full_name: string } | null;
    created_by_profile: { full_name: string } | null;
    guardian: { full_name: string } | null;
    case: { folio: string; title: string } | null;
  };
  const row = data as unknown as Row;

  const [{ data: studentLinks }, { data: attachments }] = await Promise.all([
    supabase.from("case_minute_students").select("student:students(id, first_names, last_names, run)").eq("minute_id", id),
    supabase.from("case_minute_attachments").select("*").eq("minute_id", id).order("created_at", { ascending: false }),
  ]);
  type LinkRow = { student: StudentName | null };
  const students = ((studentLinks ?? []) as unknown as LinkRow[]).map((l) => l.student).filter((s): s is StudentName => Boolean(s));

  return {
    ...row,
    responsible_name: row.responsible?.full_name ?? "—",
    created_by_name: row.created_by_profile?.full_name ?? "—",
    guardian_name: row.guardian?.full_name ?? null,
    case_folio: row.case?.folio ?? "—",
    case_title: row.case?.title ?? "—",
    students,
    attachments: attachments ?? [],
  };
}
