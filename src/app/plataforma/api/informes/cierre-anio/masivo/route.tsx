import { NextResponse } from "next/server";
import { renderToBuffer, Document } from "@react-pdf/renderer";
import { createClient } from "@/lib/supabase/server";
import { CertificadoCierreAnioPage } from "@/lib/pdf/CertificadoCierreAnioDocument";
import { formalCourseName, nextFormalCourseName, isEnsenanzaBasica } from "@/lib/pdf/academic-certificate-wording";
import { getHomeroomTeacherName } from "@/services/students";
import { getDirectorSignatureDataUri, getInstitutionalStampDataUri } from "@/lib/pdf/institutional-signatures";
import { getInstitutionalProfile, getPromotionTexts } from "@/services/school-config";
import { foundationFor, getCoursePromotion, getRecommendations } from "@/services/promotion";
import { getSessionContext } from "@/features/auth/session";
import { canWrite } from "@/features/auth/can";

export const runtime = "nodejs";

const ALLOWED_ROLES = ["director", "utp", "administrativo", "superadmin"] as const;

/** Impresión masiva del Informe de Cierre de Año de un curso completo -- ver comentario equivalente en informes/semestral/masivo/route.tsx. */
export async function POST(request: Request) {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!canWrite(session.roles, [...ALLOWED_ROLES])) {
    return NextResponse.json({ error: "No tienes permiso para emitir estos informes" }, { status: 403 });
  }
  const supabase = await createClient();

  const { course_id, academic_year_id } = await request.json();
  if (!course_id || !academic_year_id) return NextResponse.json({ error: "Datos incompletos" }, { status: 400 });

  const { data: year } = await supabase.from("academic_years").select("year").eq("id", academic_year_id).maybeSingle();
  if (!year) return NextResponse.json({ error: "Año no encontrado" }, { status: 404 });

  const { data: course } = await supabase.from("courses").select("level, letter").eq("id", course_id).maybeSingle();
  if (!course) return NextResponse.json({ error: "Curso no encontrado" }, { status: 404 });
  if (!isEnsenanzaBasica(course.level)) {
    return NextResponse.json({ error: "El Informe de Cierre de Año aplica solo a cursos de Enseñanza Básica (1° a 8° Básico)" }, { status: 400 });
  }

  const rows = await getCoursePromotion(course_id, academic_year_id, year.year);
  // Quienes están pendientes de resolución quedan fuera; el resto se emite sin esperar.
  const available = rows.filter((r) => r.facts.average !== null && !r.block);
  if (available.length === 0) {
    return NextResponse.json(
      { error: "Ningún estudiante de este curso tiene notas y situación final lista para emitir todavía." },
      { status: 400 }
    );
  }
  const recommendations = await getRecommendations(academic_year_id, available.map((r) => r.studentId));

  const [homeroomTeacher, directorSignatureDataUri, stampDataUri, profile] = await Promise.all([
    getHomeroomTeacherName(course_id),
    getDirectorSignatureDataUri(),
    getInstitutionalStampDataUri(),
    getInstitutionalProfile(),
  ]);

  const courseFormalName = formalCourseName(course.level, course.letter);
  const nextCourseFormalName = nextFormalCourseName(course.level);
  const issuedAt = new Date().toISOString();

  const texts = await getPromotionTexts();
  const buffer = await renderToBuffer(
    <Document title={`Informes de Cierre de Año - ${course.level} ${course.letter}`}>
      {available.map((row) => (
        <CertificadoCierreAnioPage
          key={row.studentId}
          folio="—"
          studentName={row.report.studentName}
          studentRun={row.report.studentRun}
          courseFormalName={courseFormalName}
          nextCourseFormalName={nextCourseFormalName}
          year={year.year}
          rows={row.report.rows}
          generalAverage={row.report.generalAverage}
          attendanceRate={row.attendance.rate}
          situation={row.result}
          foundation={foundationFor(row, texts)}
          recommendation={recommendations.get(row.studentId) ?? null}
          homeroomTeacherName={homeroomTeacher}
          issuedAt={issuedAt}
          verificationCode="Impresión masiva — no constituye emisión oficial individual"
          directorSignatureDataUri={directorSignatureDataUri}
          stampDataUri={stampDataUri}
          profile={profile}
        />
      ))}
    </Document>
  );

  await supabase.rpc("log_audit", {
    p_action: "imprimir_informes_curso",
    p_module: "informes",
    p_entity: "courses",
    p_entity_id: course_id,
    p_details: { cert_type: "cierre_anio", academic_year_id, student_count: available.length, pending_count: rows.length - available.length },
  });

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="informes-cierre-anio-${course.level}-${course.letter}.pdf"`,
    },
  });
}
