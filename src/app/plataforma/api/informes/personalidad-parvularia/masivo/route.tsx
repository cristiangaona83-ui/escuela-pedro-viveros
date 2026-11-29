import { NextResponse } from "next/server";
import { renderToBuffer, Document } from "@react-pdf/renderer";
import { createClient } from "@/lib/supabase/server";
import { EarlyPersonalityReportPage } from "@/lib/pdf/EarlyPersonalityReportDocument";
import { getEarlyCourse, getEarlyCourseReports } from "@/services/early-personality";
import { getHomeroomTeacherName } from "@/services/students";
import { getSessionContext } from "@/features/auth/session";
import { parseEarlyPeriod } from "@/config/early-personality";
import { slugify } from "@/lib/utils";

export const runtime = "nodejs";

/**
 * Impresión masiva: el informe de todos los niños(as) del curso en un solo PDF.
 * GET ?course_id=...&year=<academic_year_id>&periodo=sem1|sem2|anual.
 */
export async function GET(request: Request) {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const courseId = searchParams.get("course_id");
  const yearId = searchParams.get("year");
  const period = parseEarlyPeriod(searchParams.get("periodo"));
  if (!courseId || !yearId || !period) return NextResponse.json({ error: "Datos incompletos" }, { status: 400 });

  const course = await getEarlyCourse(courseId, yearId);
  if (!course) return NextResponse.json({ error: "Curso de Prekínder o Kínder no encontrado" }, { status: 404 });
  if (!course.canRead) return NextResponse.json({ error: "No tienes permiso para emitir estos informes" }, { status: 403 });

  const reports = await getEarlyCourseReports(courseId, yearId, period);
  if (reports.length === 0) return NextResponse.json({ error: "El curso no tiene niños(as) con matrícula activa" }, { status: 404 });

  const context = { educatorName: await getHomeroomTeacherName(courseId) };
  const buffer = await renderToBuffer(
    <Document title={`Informes de Personalidad ${course.label}`}>
      {reports.map((report) => (
        <EarlyPersonalityReportPage key={report.studentId} report={report} context={context} />
      ))}
    </Document>
  );

  const supabase = await createClient();
  await supabase.rpc("log_audit", {
    p_action: "emitir_informe_personalidad_parvularia_masivo",
    p_module: "informes",
    p_entity: "courses",
    p_entity_id: courseId,
    p_details: { course: course.label, year: reports[0].year, periodo: period, students: reports.length },
  });

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="informes-personalidad-${slugify(course.label)}-${period}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
