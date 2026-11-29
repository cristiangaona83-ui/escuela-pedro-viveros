import { NextResponse } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";
import { createClient } from "@/lib/supabase/server";
import { LicenciaBasicaDocument } from "@/lib/pdf/LicenciaBasicaDocument";
import { DiplomaKinderDocument } from "@/lib/pdf/DiplomaKinderDocument";
import { parvulariaLevelOf } from "@/config/parvularia";
import { getDirectorSignature } from "@/lib/pdf/director-signature";
import { isOctavoBasico } from "@/lib/pdf/academic-certificate-wording";
import { getCourseSubjectAverages } from "@/services/report-data";
import { getInstitutionalProfile } from "@/services/school-config";
import { getSessionContext } from "@/features/auth/session";
import { canWrite } from "@/features/auth/can";
import { slugify } from "@/lib/utils";

export const runtime = "nodejs";

const ALLOWED_ROLES = ["director", "utp", "administrativo", "superadmin"] as const;

/**
 * Licencias de los estudiantes elegidos de un curso, una hoja por estudiante:
 * Licencia de Enseñanza Básica (8° Básico) o Diploma de Egreso (Kínder), según
 * el curso:
 * GET ?course_id=...&year=<academic_year_id>&date=YYYY-MM-DD&paper=carta|oficio[&firma=1][&descargar=1]&student_id=...&student_id=...
 * Con descargar=1 el PDF se guarda como archivo; sin él se abre en el navegador (para imprimir).
 */
export async function GET(request: Request) {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!canWrite(session.roles, [...ALLOWED_ROLES])) {
    return NextResponse.json({ error: "No tienes permiso para emitir licencias" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const courseId = searchParams.get("course_id");
  const yearId = searchParams.get("year");
  const date = searchParams.get("date") ?? "";
  const paper = searchParams.get("paper") === "oficio" ? "oficio" : "carta";
  const selected = new Set(searchParams.getAll("student_id"));
  const parsed = new Date(`${date}T12:00:00Z`);
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(date);
  if (!courseId || !yearId || !validDate || selected.size === 0) {
    return NextResponse.json({ error: "Datos incompletos: elige al menos un estudiante y una fecha válida" }, { status: 400 });
  }

  const supabase = await createClient();
  const [{ data: year }, { data: course }] = await Promise.all([
    supabase.from("academic_years").select("year").eq("id", yearId).maybeSingle(),
    supabase.from("courses").select("level, letter").eq("id", courseId).eq("academic_year_id", yearId).maybeSingle(),
  ]);
  if (!year || !course) return NextResponse.json({ error: "Curso o año no encontrado" }, { status: 404 });
  const isKinder = parvulariaLevelOf(course.level) === "Kínder";
  if (!isKinder && !isOctavoBasico(course.level)) {
    return NextResponse.json({ error: "Las licencias se emiten solo para 8° Básico y Kínder" }, { status: 400 });
  }

  // Solo estudiantes con matrícula activa en ese curso y año, aunque la URL pida otros.
  const reports = (await getCourseSubjectAverages(courseId, yearId, undefined, { excludeTalleres: true })).filter((r) => selected.has(r.studentId));
  if (reports.length !== selected.size) {
    return NextResponse.json({ error: "Algún estudiante seleccionado no tiene matrícula activa en este curso" }, { status: 400 });
  }

  const [profile, signature] = await Promise.all([
    getInstitutionalProfile(),
    searchParams.get("firma") === "1" ? getDirectorSignature() : Promise.resolve(null),
  ]);

  const buildDocument = isKinder ? DiplomaKinderDocument : LicenciaBasicaDocument;
  const buffer = await renderToBuffer(
    buildDocument({
      students: reports.map((r) => ({ studentName: r.studentName, studentRun: r.studentRun })),
      school: {
        name: profile.name,
        rbd: profile.rbd,
        region: profile.officialRecognition.region,
        province: profile.officialRecognition.province,
        commune: profile.officialRecognition.commune,
        director: profile.director,
      },
      year: year.year,
      issueDate: date,
      paper,
      signatureDataUri: signature?.signatureDataUri,
      stampDataUri: signature?.stampDataUri,
    })
  );

  const { error: auditError } = await supabase.rpc("log_audit", {
    p_action: isKinder ? "emitir_diploma_kinder" : "emitir_licencia_basica",
    p_module: "informes",
    p_entity: "courses",
    p_entity_id: courseId,
    p_details: {
      academic_year_id: yearId,
      fecha: date,
      con_firma_digital: Boolean(signature),
      student_ids: reports.map((r) => r.studentId),
    },
  });
  if (auditError) console.error("[informes/licencia] log_audit error", { code: auditError.code, message: auditError.message });

  const suffix = reports.length === 1 ? slugify(reports[0].studentName) : `${reports.length}-estudiantes`;
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${searchParams.get("descargar") === "1" ? "attachment" : "inline"}; filename="${isKinder ? "diploma" : "licencia-basica"}-${year.year}-${slugify(`${course.level} ${course.letter}`)}-${suffix}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
