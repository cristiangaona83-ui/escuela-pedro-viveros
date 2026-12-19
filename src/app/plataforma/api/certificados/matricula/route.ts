import { NextResponse } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";
import QRCode from "qrcode";
import { createClient } from "@/lib/supabase/server";
import { CertificateMatricula } from "@/lib/pdf/CertificateMatricula";
import { getCertificateSignature, getInstitutionalProfile } from "@/services/school-config";
import { getDirectorSignatureDataUri, getInstitutionalStampDataUri } from "@/lib/pdf/institutional-signatures";
import { SITE } from "@/config/site";
import { getSessionContext } from "@/features/auth/session";
import { canWrite } from "@/features/auth/can";
import { ENROLLMENT_CERTIFICATE_ROLES } from "@/lib/enrollment-roles";

export const runtime = "nodejs";

const CERT_TYPE = "certificado_matricula";

/**
 * Emite el Certificado de Matrícula de una matrícula vigente.
 * body: { enrollment_id } (pestaña Matrícula) o { student_id, academic_year_id } (pestaña Certificados).
 */
export async function POST(request: Request) {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!canWrite(session.roles, ENROLLMENT_CERTIFICATE_ROLES)) {
    return NextResponse.json({ error: "No tienes permiso para emitir este certificado" }, { status: 403 });
  }
  const supabase = await createClient();

  const { enrollment_id, student_id, academic_year_id } = await request.json();
  if (!enrollment_id && !(student_id && academic_year_id)) {
    return NextResponse.json({ error: "Datos incompletos" }, { status: 400 });
  }

  let enrollmentQuery = supabase
    .from("enrollments")
    .select("id, student_id, academic_year_id, status, enrolled_at, enrollment_number, students(first_names, last_names, run), courses(level, letter), academic_years(year)");
  enrollmentQuery = enrollment_id
    ? enrollmentQuery.eq("id", enrollment_id)
    : enrollmentQuery.eq("student_id", student_id).eq("academic_year_id", academic_year_id);
  const { data: enrollmentData } = await enrollmentQuery.maybeSingle();

  const enrollment = enrollmentData as unknown as {
    id: string;
    student_id: string;
    academic_year_id: string;
    status: string;
    enrolled_at: string | null;
    enrollment_number: string | null;
    students: { first_names: string; last_names: string; run: string } | null;
    courses: { level: string; letter: string } | null;
    academic_years: { year: number } | null;
  } | null;

  if (!enrollment || !enrollment.students || !enrollment.academic_years) {
    return NextResponse.json({ error: "Matrícula no encontrada" }, { status: 404 });
  }
  if (enrollment.status !== "activa") {
    return NextResponse.json({ error: "La matrícula no está vigente (estudiante retirado o trasladado)." }, { status: 409 });
  }

  const student = enrollment.students;
  const year = enrollment.academic_years.year;
  const studentName = `${student.first_names} ${student.last_names}`;
  const courseLabel = enrollment.courses ? [enrollment.courses.level, enrollment.courses.letter].filter(Boolean).join(" ") : "—";

  const { data: folio, error: folioError } = await supabase.rpc("next_certificate_folio", { p_cert_type: CERT_TYPE, p_year: year });
  if (folioError || !folio) {
    console.error("[certificados/matricula] next_certificate_folio error", { code: folioError?.code, message: folioError?.message });
    return NextResponse.json({ error: "No se pudo generar el folio" }, { status: 500 });
  }

  const { data: certificate, error: insertError } = await supabase
    .from("certificates")
    .insert({
      folio,
      cert_type: CERT_TYPE,
      student_id: enrollment.student_id,
      academic_year_id: enrollment.academic_year_id,
      issued_by: session.userId,
      payload: { studentName, courseLabel, year, enrollmentNumber: enrollment.enrollment_number, enrolledAt: enrollment.enrolled_at },
    })
    .select("*")
    .single();

  if (insertError || !certificate) {
    console.error("[certificados/matricula] certificates insert error", {
      code: insertError?.code, message: insertError?.message, details: insertError?.details, hint: insertError?.hint, enrollment_id, folio,
    });
    const friendly =
      insertError?.code === "23505"
        ? "Ya existe un certificado con ese folio. Vuelve a intentarlo."
        : insertError?.code === "23514"
          ? "Falta ejecutar en Supabase la actualización 0074 (certificado de matrícula)."
          : "No se pudo registrar el certificado";
    return NextResponse.json({ error: friendly }, { status: 500 });
  }

  const { error: auditError } = await supabase.rpc("log_audit", {
    p_action: "emitir_certificado",
    p_module: "certificados",
    p_entity: "certificates",
    p_entity_id: certificate.id,
    p_details: { folio, cert_type: CERT_TYPE, student_id: enrollment.student_id },
  });
  if (auditError) {
    console.error("[certificados/matricula] log_audit error (certificado ya registrado)", { code: auditError.code, message: auditError.message });
  }

  const [signature, directorSignatureDataUri, stampDataUri, profile] = await Promise.all([
    getCertificateSignature(),
    getDirectorSignatureDataUri(),
    getInstitutionalStampDataUri(),
    getInstitutionalProfile(),
  ]);
  // El QR apunta siempre al dominio institucional en producción (ver alumno-regular).
  const baseUrl = process.env.NODE_ENV === "production" ? SITE.domains.public : new URL(request.url).origin;
  const verifyUrl = `${baseUrl}/verificar?code=${certificate.verification_code}`;
  const qrDataUrl = await QRCode.toDataURL(verifyUrl, { margin: 1, width: 200 });

  const buffer = await renderToBuffer(
    CertificateMatricula({
      folio,
      studentName,
      studentRun: student.run,
      courseLabel,
      year,
      enrollmentNumber: enrollment.enrollment_number,
      enrolledAt: enrollment.enrolled_at,
      issuedAt: certificate.issued_at,
      signatureName: signature.name,
      signatureTitle: signature.title,
      qrDataUrl,
      verificationCode: certificate.verification_code,
      directorSignatureDataUri,
      stampDataUri,
      profile,
    })
  );

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="certificado-matricula-${folio}.pdf"`,
    },
  });
}
