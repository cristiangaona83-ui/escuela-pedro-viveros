import "server-only";
import { renderToBuffer } from "@react-pdf/renderer";
import QRCode from "qrcode";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, RoleCode } from "@/types/database";
import { WithdrawalDocument } from "@/lib/pdf/WithdrawalDocuments";
import { getCertificateSignature, getInstitutionalProfile } from "@/services/school-config";
import { getDirectorSignatureDataUri, getInstitutionalStampDataUri } from "@/lib/pdf/institutional-signatures";
import { SITE } from "@/config/site";
import { canWrite } from "@/features/auth/can";
import { WITHDRAWAL_DOCUMENT_ROLES, isWithdrawalCertType, type WithdrawalCertType } from "@/lib/withdrawal-roles";

/**
 * PDF de la Constancia de retiro y del Certificado de traslado
 * (supabase/migrations/0078_documentos_de_retiro.sql).
 *
 * El documento (folio, código de verificación y datos) lo emite la base de
 * datos al registrar el retiro. Aquí se genera su PDF y se ARCHIVA una sola
 * vez en archivos-internos/certificados/retiros/{retiro}/ (mismo mecanismo
 * que el informe de promoción): desde entonces se entrega siempre ese mismo
 * archivo. Si la generación o el archivo fallan, el documento queda
 * "pendiente" y se vuelve a intentar en la próxima descarga, sin repetir el
 * retiro ni tocar la matrícula.
 */

const BUCKET = "archivos-internos";

type Client = SupabaseClient<Database>;

/** Un documento de retiro tal como lo devuelven withdraw_student / issue_withdrawal_documents. */
export interface WithdrawalCertificate {
  id: string;
  cert_type: WithdrawalCertType;
  folio: string;
  issued_at: string;
  verification_code: string;
  withdrawal_id: string;
  storage_path: string | null;
  payload: {
    studentName: string;
    studentRun: string;
    courseLabel: string;
    year: number;
    effectiveDate: string;
    destinationSchool?: string | null;
  };
}

export interface ArchiveResult {
  id: string;
  cert_type: WithdrawalCertType;
  folio: string;
  /** "listo": PDF archivado. "pendiente": se generará en la próxima descarga. */
  pdf: "listo" | "pendiente";
}

/** Ruta fija del PDF archivado: un reintento nunca crea un segundo archivo. */
export function withdrawalPdfPath(cert: WithdrawalCertificate): string {
  return `certificados/retiros/${cert.withdrawal_id}/${cert.cert_type}-${cert.folio}.pdf`;
}

/** Genera el PDF de un documento de retiro (con la firma y el timbre vigentes). */
export async function renderWithdrawalPdf(cert: WithdrawalCertificate, origin: string): Promise<Buffer> {
  const [signature, directorSignatureDataUri, stampDataUri, profile] = await Promise.all([
    getCertificateSignature(),
    getDirectorSignatureDataUri(),
    getInstitutionalStampDataUri(),
    getInstitutionalProfile(),
  ]);
  // Igual que los demás certificados: el QR apunta al dominio institucional en producción.
  const baseUrl = process.env.NODE_ENV === "production" ? SITE.domains.public : origin;
  const qrDataUrl = await QRCode.toDataURL(`${baseUrl}/verificar?code=${cert.verification_code}`, { margin: 1, width: 200 });

  return renderToBuffer(
    WithdrawalDocument({
      type: cert.cert_type,
      folio: cert.folio,
      studentName: cert.payload.studentName,
      studentRun: cert.payload.studentRun,
      courseLabel: cert.payload.courseLabel,
      year: cert.payload.year,
      effectiveDate: cert.payload.effectiveDate,
      destinationSchool: cert.payload.destinationSchool ?? null,
      issuedAt: cert.issued_at,
      signatureName: signature.name,
      signatureTitle: signature.title,
      qrDataUrl,
      verificationCode: cert.verification_code,
      directorSignatureDataUri,
      stampDataUri,
      profile,
    })
  );
}

/**
 * Genera y archiva el PDF si todavía no está archivado. Solo archiva quien
 * puede leer la firma del Director (WITHDRAWAL_DOCUMENT_ROLES): si retira
 * otro rol (p. ej. Convivencia), el PDF queda pendiente y lo archiva la
 * primera descarga de un usuario autorizado, para que nunca quede sin firma.
 */
export async function archiveWithdrawalPdf(
  supabase: Client,
  cert: WithdrawalCertificate,
  roles: RoleCode[],
  origin: string
): Promise<{ result: ArchiveResult; pdf: Buffer | null }> {
  const base = { id: cert.id, cert_type: cert.cert_type, folio: cert.folio };
  if (cert.storage_path) return { result: { ...base, pdf: "listo" }, pdf: null };
  if (!canWrite(roles, WITHDRAWAL_DOCUMENT_ROLES)) return { result: { ...base, pdf: "pendiente" }, pdf: null };

  try {
    const pdf = await renderWithdrawalPdf(cert, origin);
    const path = withdrawalPdfPath(cert);
    const { error: uploadError } = await supabase.storage
      .from(BUCKET)
      .upload(path, new Uint8Array(pdf), { contentType: "application/pdf", upsert: false });
    // Si ya existe (un intento anterior lo subió pero no alcanzó a registrarlo), se usa ese archivo.
    const alreadyThere = uploadError && /exists|duplicate/i.test(uploadError.message);
    if (uploadError && !alreadyThere) {
      console.error("[retiros] upload error", { folio: cert.folio, message: uploadError.message });
      return { result: { ...base, pdf: "pendiente" }, pdf };
    }
    const { error: pathError } = await supabase.rpc("set_withdrawal_certificate_pdf", {
      p_certificate_id: cert.id,
      p_storage_path: path,
    });
    if (pathError) {
      console.error("[retiros] set_withdrawal_certificate_pdf error", { folio: cert.folio, message: pathError.message });
      return { result: { ...base, pdf: "pendiente" }, pdf };
    }
    return { result: { ...base, pdf: "listo" }, pdf: alreadyThere ? null : pdf };
  } catch (error) {
    console.error("[retiros] render error", { folio: cert.folio, error });
    return { result: { ...base, pdf: "pendiente" }, pdf: null };
  }
}

/** Documento de retiro por id, con el cliente de la sesión (RLS decide si se puede ver). */
export async function getWithdrawalCertificate(supabase: Client, id: string): Promise<WithdrawalCertificate | null> {
  const { data } = await supabase
    .from("certificates")
    .select("id, cert_type, folio, issued_at, verification_code, withdrawal_id, storage_path, payload")
    .eq("id", id)
    .maybeSingle();
  const row = data as unknown as WithdrawalCertificate | null;
  if (!row || !row.withdrawal_id || !isWithdrawalCertType(row.cert_type)) return null;
  return row;
}

/** PDF archivado de un documento de retiro, o null si no está o no se puede leer. */
export async function downloadArchivedWithdrawalPdf(supabase: Client, cert: WithdrawalCertificate): Promise<ArrayBuffer | null> {
  if (!cert.storage_path) return null;
  const { data, error } = await supabase.storage.from(BUCKET).download(cert.storage_path);
  if (error || !data) return null;
  return data.arrayBuffer();
}

export interface WithdrawalRow {
  id: string;
  student_id: string;
  effective_date: string;
  destination_school: string | null;
  student_name: string;
  student_run: string;
  course_label: string;
  school_year: number;
  created_at: string;
  documents: { id: string; cert_type: WithdrawalCertType; folio: string; storage_path: string | null; status: string }[];
}

/** Retiros registrados con sus documentos (los más recientes primero). */
export async function listWithdrawals(supabase: Client, opts: { studentId?: string; limit?: number } = {}): Promise<WithdrawalRow[]> {
  let query = supabase
    .from("student_withdrawals")
    .select("id, student_id, effective_date, destination_school, student_name, student_run, course_label, school_year, created_at")
    .order("created_at", { ascending: false })
    .limit(opts.limit ?? 200);
  if (opts.studentId) query = query.eq("student_id", opts.studentId);
  const { data: withdrawals } = await query;
  const rows = (withdrawals ?? []) as Omit<WithdrawalRow, "documents">[];
  if (rows.length === 0) return [];

  const { data: certs } = await supabase
    .from("certificates")
    .select("id, cert_type, folio, storage_path, status, withdrawal_id")
    .in("withdrawal_id", rows.map((r) => r.id));
  const byWithdrawal = new Map<string, WithdrawalRow["documents"]>();
  for (const c of (certs ?? []) as unknown as (WithdrawalRow["documents"][number] & { withdrawal_id: string })[]) {
    const list = byWithdrawal.get(c.withdrawal_id) ?? [];
    list.push({ id: c.id, cert_type: c.cert_type, folio: c.folio, storage_path: c.storage_path, status: c.status });
    byWithdrawal.set(c.withdrawal_id, list);
  }
  return rows.map((r) => ({
    ...r,
    documents: (byWithdrawal.get(r.id) ?? []).sort((a, b) => (a.cert_type === "constancia_retiro" ? -1 : b.cert_type === "constancia_retiro" ? 1 : 0)),
  }));
}
