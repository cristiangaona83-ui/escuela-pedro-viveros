import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/features/auth/session";
import { canWrite } from "@/features/auth/can";
import { WITHDRAWAL_DOCUMENT_ROLES } from "@/lib/withdrawal-roles";
import { archiveWithdrawalPdf, downloadArchivedWithdrawalPdf, getWithdrawalCertificate, withdrawalPdfPath } from "@/services/withdrawal-documents";

export const runtime = "nodejs";

/**
 * Descarga la Constancia de retiro o el Certificado de traslado. Entrega el
 * PDF archivado; si quedó pendiente, lo genera y lo archiva ahora. Mismos
 * controles que los certificados del estudiante: rol autorizado y RLS sobre
 * certificates y sobre la carpeta del archivo. ?descargar=1 lo baja como archivo.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!canWrite(session.roles, WITHDRAWAL_DOCUMENT_ROLES)) {
    return NextResponse.json({ error: "No tienes permiso para ver este documento." }, { status: 403 });
  }

  const supabase = await createClient();
  const cert = await getWithdrawalCertificate(supabase, id);
  if (!cert) return NextResponse.json({ error: "Documento no encontrado" }, { status: 404 });

  let pdf: ArrayBuffer | Uint8Array | null = await downloadArchivedWithdrawalPdf(supabase, cert);
  if (!pdf) {
    const url = new URL(request.url);
    const archived = await archiveWithdrawalPdf(supabase, cert, session.roles, url.origin);
    // Si otro intento ya lo había archivado, se entrega ese mismo archivo.
    pdf = archived.pdf ?? (archived.result.pdf === "listo" ? await downloadArchivedWithdrawalPdf(supabase, { ...cert, storage_path: withdrawalPdfPath(cert) }) : null);
    if (!pdf) return NextResponse.json({ error: "No se pudo generar el PDF. Vuelve a intentarlo." }, { status: 500 });
  }

  const download = new URL(request.url).searchParams.get("descargar") === "1";
  const name = `${cert.cert_type === "constancia_retiro" ? "constancia-retiro" : "certificado-traslado"}-${cert.folio}.pdf`;
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
}
