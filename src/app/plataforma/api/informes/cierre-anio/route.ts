import { NextResponse } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";
import { createClient } from "@/lib/supabase/server";
import { CertificadoCierreAnioDocument } from "@/lib/pdf/CertificadoCierreAnioDocument";
import { formalCourseName, nextFormalCourseName, isEnsenanzaBasica } from "@/lib/pdf/academic-certificate-wording";
import { getHomeroomTeacherName } from "@/services/students";
import { getDirectorSignatureDataUri, getInstitutionalStampDataUri } from "@/lib/pdf/institutional-signatures";
import { getInstitutionalProfile, getPromotionTexts } from "@/services/school-config";
import { foundationFor, getRecommendations, getStudentPromotion } from "@/services/promotion";
import { getSessionContext } from "@/features/auth/session";
import { canWrite } from "@/features/auth/can";

export const runtime = "nodejs";

const ALLOWED_ROLES = ["director", "utp", "administrativo", "superadmin"] as const;

export async function POST(request: Request) {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!canWrite(session.roles, [...ALLOWED_ROLES])) {
    return NextResponse.json({ error: "No tienes permiso para emitir este certificado" }, { status: 403 });
  }
  const supabase = await createClient();

  const { student_id, academic_year_id, draft } = await request.json();
  if (!student_id || !academic_year_id) return NextResponse.json({ error: "Datos incompletos" }, { status: 400 });

  const { data: year } = await supabase.from("academic_years").select("year").eq("id", academic_year_id).maybeSingle();
  if (!year) return NextResponse.json({ error: "Año no encontrado" }, { status: 404 });

  const row = await getStudentPromotion(student_id, academic_year_id, year.year);
  if (!row) return NextResponse.json({ error: "El estudiante no tiene matrícula en ese año" }, { status: 404 });
  const { report } = row;
  if (!isEnsenanzaBasica(report.courseLevel)) {
    return NextResponse.json({ error: "El Certificado de Cierre de Año Escolar aplica solo a cursos de Enseñanza Básica (1° a 8° Básico)" }, { status: 400 });
  }

  const recommendation = (await getRecommendations(academic_year_id, [student_id])).get(student_id) ?? null;
  const pageData = {
    studentName: report.studentName,
    studentRun: report.studentRun,
    courseFormalName: formalCourseName(report.courseLevel, report.courseLetter),
    nextCourseFormalName: nextFormalCourseName(report.courseLevel),
    year: year.year,
    rows: report.rows,
    generalAverage: report.generalAverage,
    attendanceRate: row.attendance.rate,
    recommendation,
  };

  // Borrador: no consume folio, no se registra como certificado y no lleva firmas.
  if (draft) {
    const [homeroomTeacher, profile] = await Promise.all([getHomeroomTeacherName(report.courseId), getInstitutionalProfile()]);
    const preview = await renderToBuffer(
      CertificadoCierreAnioDocument({
        ...pageData,
        situation: null,
        draft: true,
        folio: "BORRADOR",
        verificationCode: "Documento no definitivo",
        homeroomTeacherName: homeroomTeacher,
        issuedAt: new Date().toISOString(),
        profile,
      })
    );
    return new NextResponse(new Uint8Array(preview), {
      headers: { "Content-Type": "application/pdf", "Content-Disposition": 'inline; filename="borrador-informe-cierre.pdf"' },
    });
  }

  // La situación final la registra UTP o Dirección: no se deduce de las notas. Se revisa antes de emitir folio.
  const situation = row.result;
  if (row.block || !situation) {
    return NextResponse.json(
      { error: `${row.block ?? "Falta registrar la situación final"}. Puede revisarse en Informes → Promoción escolar.` },
      { status: 400 }
    );
  }
  const foundation = foundationFor(row, await getPromotionTexts());

  const { data: folio, error: folioError } = await supabase.rpc("next_certificate_folio", {
    p_cert_type: "cierre_anio",
    p_year: year.year,
  });
  if (folioError || !folio) {
    console.error("[informes/cierre-anio] next_certificate_folio error", {
      code: folioError?.code, message: folioError?.message, details: folioError?.details, hint: folioError?.hint,
    });
    return NextResponse.json({ error: "No se pudo generar el folio" }, { status: 500 });
  }

  const { data: certificate, error: insertError } = await supabase
    .from("certificates")
    .insert({
      folio,
      cert_type: "cierre_anio",
      student_id,
      academic_year_id,
      issued_by: session.userId,
      // Se guarda lo que decía el documento: un cambio posterior no altera su historia.
      payload: { generalAverage: report.generalAverage, situation, attendanceRate: row.attendance.rate, foundation, recommendation },
    })
    .select("*")
    .single();
  if (insertError || !certificate) {
    console.error("[informes/cierre-anio] certificates insert error", {
      code: insertError?.code, message: insertError?.message, details: insertError?.details, hint: insertError?.hint,
      student_id, academic_year_id, folio,
    });
    const friendly = insertError?.code === "23505" ? "Ya existe un certificado con ese folio. Vuelve a intentarlo." : "No se pudo registrar el certificado";
    return NextResponse.json({ error: friendly }, { status: 500 });
  }

  const { error: auditError } = await supabase.rpc("log_audit", {
    p_action: "emitir_informe",
    p_module: "informes",
    p_entity: "certificates",
    p_entity_id: certificate.id,
    p_details: { folio, cert_type: "cierre_anio", student_id },
  });
  if (auditError) {
    console.error("[informes/cierre-anio] log_audit error (certificado ya registrado, no se interrumpe la emisión)", {
      code: auditError.code, message: auditError.message,
    });
  }

  const [homeroomTeacher, directorSignatureDataUri, stampDataUri, profile] = await Promise.all([
    getHomeroomTeacherName(report.courseId),
    getDirectorSignatureDataUri(),
    getInstitutionalStampDataUri(),
    getInstitutionalProfile(),
  ]);

  const buffer = await renderToBuffer(
    CertificadoCierreAnioDocument({
      ...pageData,
      folio,
      situation,
      foundation,
      homeroomTeacherName: homeroomTeacher,
      issuedAt: certificate.issued_at,
      verificationCode: certificate.verification_code,
      directorSignatureDataUri,
      stampDataUri,
      profile,
    })
  );

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="informe-cierre-anio-${folio}.pdf"`,
    },
  });
}
