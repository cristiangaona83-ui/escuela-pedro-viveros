import { NextResponse } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";
import { createClient } from "@/lib/supabase/server";
import { EarlyPersonalityReportDocument } from "@/lib/pdf/EarlyPersonalityReportDocument";
import { getEarlyCourse, getEarlyCourseReports } from "@/services/early-personality";
import { getHomeroomTeacherName } from "@/services/students";
import { getSessionContext } from "@/features/auth/session";
import { parseEarlyPeriod } from "@/config/early-personality";
import { slugify } from "@/lib/utils";

export const runtime = "nodejs";

/**
 * Informe de Personalidad de un niño(a) de Prekínder/Kínder:
 * GET ?student_id=...&year=<academic_year_id>&periodo=sem1|sem2|anual.
 * No emite folio: se puede volver a generar cuantas veces haga falta.
 */
export async function GET(request: Request) {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const studentId = searchParams.get("student_id");
  const yearId = searchParams.get("year");
  const period = parseEarlyPeriod(searchParams.get("periodo"));
  if (!studentId || !yearId || !period) return NextResponse.json({ error: "Datos incompletos" }, { status: 400 });

  const supabase = await createClient();
  const { data: enrollment } = await supabase
    .from("enrollments")
    .select("course_id")
    .eq("student_id", studentId)
    .eq("academic_year_id", yearId)
    .eq("status", "activa")
    .maybeSingle();
  const course = enrollment ? await getEarlyCourse(enrollment.course_id, yearId) : null;
  if (!course) return NextResponse.json({ error: "El niño(a) no tiene matrícula activa en Prekínder o Kínder ese año" }, { status: 404 });
  if (!course.canRead) return NextResponse.json({ error: "No tienes permiso para emitir este informe" }, { status: 403 });

  const report = (await getEarlyCourseReports(course.id, yearId, period)).find((r) => r.studentId === studentId);
  if (!report) return NextResponse.json({ error: "Niño(a) no encontrado en el curso" }, { status: 404 });

  const context = { educatorName: await getHomeroomTeacherName(course.id) };
  const buffer = await renderToBuffer(EarlyPersonalityReportDocument({ report, context }));

  await supabase.rpc("log_audit", {
    p_action: "emitir_informe_personalidad_parvularia",
    p_module: "informes",
    p_entity: "early_personality_reports",
    p_entity_id: studentId,
    p_details: { course: report.courseLabel, year: report.year, periodo: period },
  });

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="informe-personalidad-${slugify(report.courseLabel)}-${slugify(report.studentName)}-${period}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
