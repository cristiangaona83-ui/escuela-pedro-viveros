import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/features/auth/session";
import { canWrite } from "@/features/auth/can";
import { WITHDRAW_ROLES } from "@/lib/withdrawal-roles";
import { archiveWithdrawalPdf, type WithdrawalCertificate } from "@/services/withdrawal-documents";

export const runtime = "nodejs";

/**
 * Emite los documentos que le falten a un retiro ya registrado y archiva sus
 * PDF. No repite el retiro ni toca la matrícula; si ya están emitidos, no
 * crea otros (la base de datos lo impide).
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!canWrite(session.roles, WITHDRAW_ROLES)) {
    return NextResponse.json({ error: "No tienes permiso para emitir estos documentos." }, { status: 403 });
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("issue_withdrawal_documents", { p_withdrawal_id: id });
  if (error || !data) return NextResponse.json({ error: error?.message || "No se pudieron emitir los documentos." }, { status: 400 });

  const origin = new URL(request.url).origin;
  const documents = [];
  for (const cert of (data.certificates ?? []) as WithdrawalCertificate[]) {
    documents.push((await archiveWithdrawalPdf(supabase, cert, session.roles, origin)).result);
  }
  return NextResponse.json({ withdrawal_id: id, documents });
}
