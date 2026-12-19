import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/features/auth/session";
import { canWrite } from "@/features/auth/can";
import { todayInSantiago } from "@/lib/bulletin-schedule";
import { WITHDRAWAL_DOCUMENT_ROLES, isWithdrawalCertType } from "@/lib/withdrawal-roles";
import { renderWithdrawalPreviewPdf } from "@/services/withdrawal-documents";

export const runtime = "nodejs";

/**
 * Vista previa de la Constancia de retiro o del Certificado de traslado de un
 * estudiante, retirado o no, para ver cómo sale el documento. No registra
 * nada en la base de datos (sin folio ni código de verificación) y el PDF va
 * marcado «VISTA PREVIA · SIN VALIDEZ», sin firma ni timbre.
 *
 * ?estudiante=<id>&anio=<academic_year_id>&tipo=constancia_retiro|certificado_traslado[&descargar=1]
 * Fecha del documento: la del retiro, si la matrícula del año ya está
 * retirada; si no, la de hoy.
 */
export async function GET(request: Request) {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!canWrite(session.roles, WITHDRAWAL_DOCUMENT_ROLES)) {
    return NextResponse.json({ error: "No tienes permiso para ver este documento." }, { status: 403 });
  }

  const params = new URL(request.url).searchParams;
  const studentId = params.get("estudiante");
  const academicYearId = params.get("anio");
  const type = params.get("tipo");
  if (!studentId || !academicYearId || !type || !isWithdrawalCertType(type)) {
    return NextResponse.json({ error: "Datos incompletos" }, { status: 400 });
  }

  const supabase = await createClient();
  const [{ data: student }, { data: enrollment }, { data: year }] = await Promise.all([
    supabase.from("students").select("first_names, last_names, run").eq("id", studentId).maybeSingle(),
    supabase
      .from("enrollments")
      .select("status, withdrawn_at, courses(level, letter)")
      .eq("student_id", studentId)
      .eq("academic_year_id", academicYearId)
      .maybeSingle(),
    supabase.from("academic_years").select("year").eq("id", academicYearId).maybeSingle(),
  ]);
  if (!student || !year) return NextResponse.json({ error: "Estudiante o año no encontrado" }, { status: 404 });

  const enr = enrollment as unknown as { status: string; withdrawn_at: string | null; courses: { level: string; letter: string } | null } | null;
  const courseLabel = enr?.courses ? [enr.courses.level, enr.courses.letter].filter(Boolean).join(" ") : "—";
  const effectiveDate = enr?.status !== "activa" && enr?.withdrawn_at ? enr.withdrawn_at.slice(0, 10) : todayInSantiago();

  let pdf: Buffer;
  try {
    pdf = await renderWithdrawalPreviewPdf({
      type,
      studentName: `${student.first_names} ${student.last_names}`.trim(),
      studentRun: student.run,
      courseLabel,
      year: year.year,
      effectiveDate,
      destinationSchool: null,
    });
  } catch (error) {
    console.error("[certificados/retiro/vista-previa] render error", error);
    return NextResponse.json({ error: "No se pudo generar la vista previa." }, { status: 500 });
  }

  const download = params.get("descargar") === "1";
  const name = `vista-previa-${type === "constancia_retiro" ? "constancia-retiro" : "certificado-traslado"}.pdf`;
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
}
