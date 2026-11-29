import { NextResponse } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";
import { createClient } from "@/lib/supabase/server";
import { PersonalityReportDocument } from "@/lib/pdf/PersonalityReportDocument";
import { getPersonalityCourse, getPersonalityCourseReports } from "@/services/personality";
import { getHomeroomTeacherName } from "@/services/students";
import { getSessionContext } from "@/features/auth/session";
import { parseSemester } from "@/config/personality";
import { SITE } from "@/config/site";
import { slugify } from "@/lib/utils";

export const runtime = "nodejs";

/**
 * Informe de Desarrollo Personal y Social de un estudiante:
 * GET ?student_id=...&year=<academic_year_id>&sem=1|2. No emite folio: se puede
 * volver a generar cuantas veces haga falta con lo registrado en ese momento.
 */
export async function GET(request: Request) {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const studentId = searchParams.get("student_id");
  const yearId = searchParams.get("year");
  const semester = parseSemester(searchParams.get("sem"));
  if (!studentId || !yearId || !semester) return NextResponse.json({ error: "Datos incompletos" }, { status: 400 });

  const supabase = await createClient();
  const { data: enrollment } = await supabase
    .from("enrollments")
    .select("course_id")
    .eq("student_id", studentId)
    .eq("academic_year_id", yearId)
    .eq("status", "activa")
    .maybeSingle();
  const course = enrollment ? await getPersonalityCourse(enrollment.course_id, yearId) : null;
  if (!course) return NextResponse.json({ error: "El estudiante no tiene matrícula activa en 1° a 8° Básico ese año" }, { status: 404 });
  if (!course.canRead) return NextResponse.json({ error: "No tienes permiso para emitir este informe" }, { status: 403 });

  const report = (await getPersonalityCourseReports(course.id, yearId, semester)).find((r) => r.studentId === studentId);
  if (!report) return NextResponse.json({ error: "Estudiante no encontrado en el curso" }, { status: 404 });

  const context = { rbd: SITE.rbd, homeroomTeacherName: await getHomeroomTeacherName(course.id) };
  const buffer = await renderToBuffer(PersonalityReportDocument({ report, context }));

  await supabase.rpc("log_audit", {
    p_action: "emitir_informe_personalidad",
    p_module: "informes",
    p_entity: "personality_reports",
    p_entity_id: studentId,
    p_details: { course: report.courseLabel, year: report.year, semestre: semester },
  });

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="informe-desarrollo-personal-${slugify(report.courseLabel)}-${slugify(report.studentName)}-sem${semester}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
