import { NextResponse } from "next/server";
import { renderToBuffer, Document } from "@react-pdf/renderer";
import { createClient } from "@/lib/supabase/server";
import { CertificadoCierreAnioPage } from "@/lib/pdf/CertificadoCierreAnioDocument";
import { formalCourseName, nextFormalCourseName, isEnsenanzaBasica } from "@/lib/pdf/academic-certificate-wording";
import { getCourseSubjectAverages } from "@/services/report-data";
import { getHomeroomTeacherName } from "@/services/students";
import { getCourseAttendanceRates } from "@/services/student-attendance";
import { getDirectorSignatureDataUri, getInstitutionalStampDataUri } from "@/lib/pdf/institutional-signatures";
import { getInstitutionalProfile } from "@/services/school-config";
import { getYearEndResults } from "@/services/academic-closure";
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

  const reports = await getCourseSubjectAverages(course_id, academic_year_id, undefined, { excludeTalleres: true });
  const results = await getYearEndResults(academic_year_id, reports.map((r) => r.studentId));
  const available = reports.filter((r) => r.generalAverage !== null && results.has(r.studentId));
  if (available.length === 0) {
    return NextResponse.json(
      { error: "Ningún estudiante de este curso tiene notas y situación final registrada todavía." },
      { status: 400 }
    );
  }

  const [homeroomTeacher, attendanceRates, directorSignatureDataUri, stampDataUri, profile] = await Promise.all([
    getHomeroomTeacherName(course_id),
    getCourseAttendanceRates(course_id, `${year.year}-01-01`, `${year.year}-12-31`),
    getDirectorSignatureDataUri(),
    getInstitutionalStampDataUri(),
    getInstitutionalProfile(),
  ]);

  const courseFormalName = formalCourseName(course.level, course.letter);
  const nextCourseFormalName = nextFormalCourseName(course.level);
  const issuedAt = new Date().toISOString();

  const buffer = await renderToBuffer(
    <Document title={`Informes de Cierre de Año - ${course.level} ${course.letter}`}>
      {available.map((report) => {
        const promoted = results.get(report.studentId) === "promovido";
        return (
          <CertificadoCierreAnioPage
            key={report.studentId}
            folio="—"
            studentName={report.studentName}
            studentRun={report.studentRun}
            courseFormalName={courseFormalName}
            nextCourseFormalName={nextCourseFormalName}
            year={year.year}
            rows={report.rows}
            generalAverage={report.generalAverage}
            attendanceRate={attendanceRates.get(report.studentId) ?? null}
            promoted={promoted}
            homeroomTeacherName={homeroomTeacher}
            issuedAt={issuedAt}
            verificationCode="Impresión masiva — no constituye emisión oficial individual"
            directorSignatureDataUri={directorSignatureDataUri}
            stampDataUri={stampDataUri}
            profile={profile}
          />
        );
      })}
    </Document>
  );

  await supabase.rpc("log_audit", {
    p_action: "imprimir_informes_curso",
    p_module: "informes",
    p_entity: "courses",
    p_entity_id: course_id,
    p_details: { cert_type: "cierre_anio", academic_year_id, student_count: available.length, pending_count: reports.length - available.length },
  });

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="informes-cierre-anio-${course.level}-${course.letter}.pdf"`,
    },
  });
}
