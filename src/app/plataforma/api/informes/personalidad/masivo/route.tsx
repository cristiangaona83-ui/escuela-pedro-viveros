import { NextResponse } from "next/server";
import { renderToBuffer, Document } from "@react-pdf/renderer";
import { createClient } from "@/lib/supabase/server";
import { PersonalityReportPage } from "@/lib/pdf/PersonalityReportDocument";
import { getPersonalityCourse, getPersonalityCourseReports } from "@/services/personality";
import { getHomeroomTeacherName } from "@/services/students";
import { getSessionContext } from "@/features/auth/session";
import { parseSemester } from "@/config/personality";
import { SITE } from "@/config/site";
import { slugify } from "@/lib/utils";

export const runtime = "nodejs";

/**
 * Impresión masiva: el informe de todos los estudiantes del curso en un solo PDF.
 * GET ?course_id=...&year=<academic_year_id>&sem=1|2.
 */
export async function GET(request: Request) {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const courseId = searchParams.get("course_id");
  const yearId = searchParams.get("year");
  const semester = parseSemester(searchParams.get("sem"));
  if (!courseId || !yearId || !semester) return NextResponse.json({ error: "Datos incompletos" }, { status: 400 });

  const course = await getPersonalityCourse(courseId, yearId);
  if (!course) return NextResponse.json({ error: "Curso de 1° a 8° Básico no encontrado" }, { status: 404 });
  if (!course.canRead) return NextResponse.json({ error: "No tienes permiso para emitir estos informes" }, { status: 403 });

  const reports = await getPersonalityCourseReports(courseId, yearId, semester);
  if (reports.length === 0) return NextResponse.json({ error: "El curso no tiene estudiantes con matrícula activa" }, { status: 404 });

  const context = { rbd: SITE.rbd, homeroomTeacherName: await getHomeroomTeacherName(courseId) };
  const buffer = await renderToBuffer(
    <Document title={`Informes de Desarrollo Personal y Social ${course.label}`}>
      {reports.map((report) => (
        <PersonalityReportPage key={report.studentId} report={report} context={context} />
      ))}
    </Document>
  );

  const supabase = await createClient();
  await supabase.rpc("log_audit", {
    p_action: "emitir_informe_personalidad_masivo",
    p_module: "informes",
    p_entity: "courses",
    p_entity_id: courseId,
    p_details: { course: course.label, year: reports[0].year, semestre: semester, students: reports.length },
  });

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="informes-desarrollo-personal-${slugify(course.label)}-sem${semester}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
