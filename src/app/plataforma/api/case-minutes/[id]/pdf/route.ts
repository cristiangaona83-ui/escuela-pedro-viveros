import { NextResponse } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";
import { createClient } from "@/lib/supabase/server";
import { CaseMinuteDocument } from "@/lib/pdf/CaseMinuteDocument";
import { getSessionContext } from "@/features/auth/session";
import { canWrite } from "@/features/auth/can";

export const runtime = "nodejs";

const ALLOWED_ROLES = ["director", "superadmin", "convivencia", "inspectoria_general"] as const;

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const includeDirectorSignature = new URL(request.url).searchParams.get("director") === "1";
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!canWrite(session.roles, [...ALLOWED_ROLES])) {
    return NextResponse.json({ error: "No tienes permiso para generar esta acta" }, { status: 403 });
  }

  const { id } = await params;
  const supabase = await createClient();

  // La consulta ya respeta RLS (module + convivencia_case_assigned para
  // inspectoria_general): defensa en profundidad, no solo ocultar el botón.
  const { data: minute } = await supabase
    .from("case_minutes")
    .select(
      "*, responsible:profiles!case_minutes_responsible_id_fkey(full_name), guardian:guardians(full_name), case:convivencia_cases(folio)"
    )
    .eq("id", id)
    .maybeSingle();
  if (!minute) return NextResponse.json({ error: "Acta no encontrada" }, { status: 404 });

  type Row = typeof minute & {
    responsible: { full_name: string } | null;
    guardian: { full_name: string } | null;
    case: { folio: string } | null;
  };
  const row = minute as unknown as Row;

  const { data: studentLinks } = await supabase
    .from("case_minute_students")
    .select("student:students(id, first_names, last_names)")
    .eq("minute_id", id);
  type StudentLinkRow = { student: { id: string; first_names: string; last_names: string } | null };
  const students = ((studentLinks ?? []) as unknown as StudentLinkRow[]).map((l) => l.student).filter((s): s is NonNullable<typeof s> => Boolean(s));
  const studentNames = students.map((s) => `${s.last_names}, ${s.first_names}`);

  let courseLabels: string[] = [];
  if (students.length > 0) {
    const { data: enrollments } = await supabase
      .from("enrollments")
      .select("courses(level, letter)")
      .in("student_id", students.map((s) => s.id))
      .eq("status", "activa");
    type EnrollmentRow = { courses: { level: string; letter: string } | null };
    courseLabels = Array.from(
      new Set(((enrollments ?? []) as unknown as EnrollmentRow[]).filter((e) => e.courses).map((e) => `${e.courses!.level} ${e.courses!.letter}`))
    );
  }

  await supabase.rpc("log_audit", {
    p_action: "generar_pdf_acta_caso",
    p_module: row.module,
    p_entity: "case_minutes",
    p_entity_id: id,
    p_details: { case_folio: row.case?.folio ?? null, minute_type: row.minute_type },
  });

  const buffer = await renderToBuffer(
    CaseMinuteDocument({
      caseFolio: row.case?.folio ?? "—",
      minuteType: row.minute_type,
      occurredOn: row.occurred_on,
      occurredTime: row.occurred_time,
      location: row.location,
      studentNames,
      courseLabels,
      guardianName: row.guardian?.full_name ?? null,
      staffPresent: row.staff_present,
      reason: row.reason,
      background: row.background,
      factsDescription: row.facts_description,
      guardianVersion: row.guardian_version,
      agreements: row.agreements,
      schoolCommitments: row.school_commitments,
      guardianCommitments: row.guardian_commitments,
      measures: row.measures,
      responsibleName: row.responsible?.full_name ?? "—",
      followupDate: row.followup_date,
      observations: row.observations,
      includeDirectorSignature,
    })
  );

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="acta-caso-${id}.pdf"`,
    },
  });
}
