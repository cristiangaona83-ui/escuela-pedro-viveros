import { NextResponse } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";
import { createClient } from "@/lib/supabase/server";
import { PsychologistReportDocument } from "@/lib/pdf/PsychologistReportDocument";
import { getSessionContext } from "@/features/auth/session";
import { canWrite } from "@/features/auth/can";

export const runtime = "nodejs";

const ALLOWED_ROLES = ["director", "superadmin", "convivencia", "psicologo"] as const;

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const includeDirectorSignature = new URL(request.url).searchParams.get("director") === "1";
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!canWrite(session.roles, [...ALLOWED_ROLES])) {
    return NextResponse.json({ error: "No tienes permiso para generar este informe" }, { status: 403 });
  }

  const { id } = await params;
  const supabase = await createClient();

  // La consulta ya respeta RLS (professional_id = auth.uid() para
  // psicologo, case_id vinculado para convivencia): defensa en
  // profundidad, no solo ocultar el botón.
  const { data: report } = await supabase
    .from("psychologist_reports")
    .select(
      "*, report_type:psychologist_report_types(label), student:students(id, first_names, last_names), professional:profiles!psychologist_reports_professional_id_fkey(full_name)"
    )
    .eq("id", id)
    .maybeSingle();
  if (!report) return NextResponse.json({ error: "Informe no encontrado" }, { status: 404 });

  type Row = typeof report & {
    report_type: { label: string } | null;
    student: { id: string; first_names: string; last_names: string } | null;
    professional: { full_name: string } | null;
  };
  const row = report as unknown as Row;

  let courseLabel: string | null = null;
  if (row.student) {
    const { data: enrollment } = await supabase
      .from("enrollments")
      .select("courses(level, letter)")
      .eq("student_id", row.student.id)
      .eq("status", "activa")
      .maybeSingle();
    type EnrollmentRow = { courses: { level: string; letter: string } | null };
    const e = enrollment as unknown as EnrollmentRow | null;
    courseLabel = e?.courses ? `${e.courses.level} ${e.courses.letter}` : null;
  }

  await supabase.rpc("log_audit", {
    p_action: "generar_pdf_informe_psicologo",
    p_module: "convivencia",
    p_entity: "psychologist_reports",
    p_entity_id: id,
    p_details: { report_type: row.report_type?.label ?? null },
  });

  const buffer = await renderToBuffer(
    PsychologistReportDocument({
      typeLabel: row.report_type?.label ?? "Informe profesional",
      reportDate: row.report_date,
      studentName: row.student ? `${row.student.last_names}, ${row.student.first_names}` : "—",
      courseLabel,
      professionalName: row.professional?.full_name ?? "—",
      reason: row.reason,
      background: row.background,
      actionsTaken: row.actions_taken,
      professionalObservations: row.professional_observations,
      agreements: row.agreements,
      institutionalRecommendations: row.institutional_recommendations,
      followup: row.followup,
      nextReviewDate: row.next_review_date,
      includeDirectorSignature,
      issuedAt: new Date().toISOString(),
    })
  );

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="informe-psicologo-${id}.pdf"`,
    },
  });
}
