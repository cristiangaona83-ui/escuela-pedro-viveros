import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/features/auth/session";
import { canWrite } from "@/features/auth/can";
import { WITHDRAW_ROLES } from "@/lib/withdrawal-roles";
import { archiveWithdrawalPdf, type WithdrawalCertificate } from "@/services/withdrawal-documents";

export const runtime = "nodejs";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Registra el retiro de un estudiante (una sola acción de Inspectoría) y, si
 * quedó guardado, archiva automáticamente el PDF de la Constancia de retiro y
 * del Certificado de traslado que la base de datos emitió en el mismo paso.
 * body: { student_id, academic_year_id, effective_date, destination_school?, reason? }
 */
export async function POST(request: Request) {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!canWrite(session.roles, WITHDRAW_ROLES)) {
    return NextResponse.json({ error: "No tienes permiso para registrar retiros." }, { status: 403 });
  }

  const body = await request.json().catch(() => ({}));
  const studentId = String(body.student_id ?? "");
  const academicYearId = String(body.academic_year_id ?? "");
  const effectiveDate = String(body.effective_date ?? "");
  if (!studentId || !academicYearId) return NextResponse.json({ error: "Datos incompletos" }, { status: 400 });
  if (!DATE_RE.test(effectiveDate)) return NextResponse.json({ error: "Indica la fecha efectiva del retiro." }, { status: 400 });

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("withdraw_student", {
    p_student_id: studentId,
    p_academic_year_id: academicYearId,
    p_reason: String(body.reason ?? "").trim() || undefined,
    p_effective_date: effectiveDate,
    p_destination_school: String(body.destination_school ?? "").trim() || undefined,
  });
  // El retiro no se guardó: no se emite nada.
  if (error || !data) {
    const message = /function .*does not exist|Could not find the function/i.test(error?.message ?? "")
      ? "Falta ejecutar en Supabase la actualización 0078 (documentos de retiro)."
      : error?.message || "No se pudo registrar el retiro.";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const origin = new URL(request.url).origin;
  const certificates = (data.certificates ?? []) as WithdrawalCertificate[];
  const documents = [];
  for (const cert of certificates) documents.push((await archiveWithdrawalPdf(supabase, cert, session.roles, origin)).result);

  return NextResponse.json({
    withdrawal_id: data.withdrawal_id,
    // Si la emisión falló, el retiro igual quedó registrado y los documentos se emiten desde Certificados.
    issue_error: data.issue_error ? "El retiro quedó registrado, pero los documentos quedaron pendientes." : null,
    documents,
  });
}
