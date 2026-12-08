import { createHash, randomUUID } from "node:crypto";
import sharp from "sharp";
import { getLogoDataUri } from "@/lib/pdf/DocumentHeader";
import { renderToBuffer } from "@react-pdf/renderer";
import { createClient } from "@/lib/supabase/server";
import { fetchAllRows } from "@/lib/supabase/fetch-all";
import { MatriculaFichaDocument } from "@/lib/pdf/MatriculaFichaDocument";
import { buildCompromisos, type CompromisosData } from "@/lib/pdf/compromisos-overlay";
import { getMatriculaFichaData, type MatriculaFichaData } from "@/services/matricula-ficha";
import { commitmentsTemplate, responsibleLine } from "@/config/enrollment-documents";
import { toCommitments, type AttachmentType, type Commitments, type SignedDocumentType } from "@/lib/commitments";
import { cleanRun, displayId } from "@/lib/run";
import { levelSortIndex } from "@/services/courses";
import type { EnrollmentFileRow, EnrollmentSignatureRow } from "@/types/database";

/** Quienes gestionan la documentación de matrícula (mismos roles que en la base de datos). */
export const DOCUMENT_ROLES = ["director", "utp", "superadmin", "inspectoria_general", "administrativo"] as const;

export const PRIVATE_FOLDER = "matricula";
const BUCKET = "archivos-internos";
/** Cambiar si cambia el diseño de un documento: las nuevas emisiones quedan como otra versión. */
const RENDER_REVISION = 5;

/** La insignia oficial a 400 px (unos 370 ppp impresa): cada versión guardada pesa mucho menos. */
async function smallCrest(): Promise<string | undefined> {
  const full = getLogoDataUri();
  if (!full) return undefined;
  const small = await sharp(Buffer.from(full.split(",")[1], "base64")).resize(400, 400, { fit: "inside" }).png().toBuffer();
  return `data:image/png;base64,${small.toString("base64")}`;
}

export interface EnrollmentSummary {
  id: string;
  studentId: string;
  academicYearId: string;
  year: number;
  courseId: string;
  course: string;
  folio: string;
  studentName: string;
  status: string;
  enrolledAt: string;
}

export async function getEnrollmentSummary(enrollmentId: string): Promise<EnrollmentSummary | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("enrollments")
    .select("id, student_id, academic_year_id, course_id, enrollment_number, status, enrolled_at, students(first_names, last_names), courses(level, letter), academic_years(year)")
    .eq("id", enrollmentId)
    .maybeSingle();
  if (!data) return null;
  const row = data as unknown as {
    id: string;
    student_id: string;
    academic_year_id: string;
    course_id: string;
    enrollment_number: string | null;
    status: string;
    enrolled_at: string;
    students: { first_names: string; last_names: string } | null;
    courses: { level: string; letter: string } | null;
    academic_years: { year: number } | null;
  };
  return {
    id: row.id,
    studentId: row.student_id,
    academicYearId: row.academic_year_id,
    year: row.academic_years?.year ?? 0,
    courseId: row.course_id,
    course: row.courses ? `${row.courses.level} ${row.courses.letter}`.trim() : "",
    folio: row.enrollment_number ?? "",
    studentName: row.students ? `${row.students.first_names} ${row.students.last_names}` : "",
    status: row.status,
    enrolledAt: row.enrolled_at ?? "",
  };
}

export async function getCommitments(enrollmentId: string, defaultDate: string): Promise<{ recorded: boolean; values: Commitments }> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("enrollment_commitments").select("*").eq("enrollment_id", enrollmentId).maybeSingle();
  if (error) throw new Error(`No se pudieron leer los compromisos: ${error.message}`);
  const values = toCommitments(data, defaultDate);
  return { recorded: Boolean(data), values: { ...values, signature_date: values.signature_date || defaultDate } };
}

/** Una sola fuente de datos para los dos documentos: la matrícula registrada. */
async function getDocumentData(summary: EnrollmentSummary, limited: boolean) {
  const [ficha, { values: commitments }] = await Promise.all([
    getMatriculaFichaData(summary.studentId, summary.academicYearId, limited),
    getCommitments(summary.id, summary.enrolledAt),
  ]);
  if (!ficha) return null;

  const f = ficha.form;
  const signer = commitments.signer === "suplente" ? f.substitute : f.guardian;
  const ids = [displayId(f.run)];
  if (f.ipe && cleanRun(f.ipe) !== cleanRun(f.run)) ids.push(`IPE ${f.ipe}`);
  const compromisos: CompromisosData = {
    studentName: [f.first_names, f.paternal_last_name, f.maternal_last_name].filter(Boolean).join(" "),
    studentId: ids.filter(Boolean).join(" · "),
    course: ficha.courseLabel,
    guardianName: signer.full_name,
    guardianId: displayId(signer.run),
    commitments,
    responsible: ficha.responsible ? responsibleLine(ficha.responsible) : undefined,
  };
  return { ficha: { ...ficha, signerName: signer.full_name } satisfies MatriculaFichaData, compromisos };
}

/**
 * Devuelve el PDF de un documento y deja registrada la versión emitida. Si los
 * antecedentes no cambiaron se entrega la misma versión guardada: reintentar o
 * reimprimir no duplica nada, y una versión firmada nunca se sobrescribe.
 */
export async function emitDocument(
  summary: EnrollmentSummary,
  doc: SignedDocumentType,
  { limited, blankChoices }: { limited: boolean; blankChoices: boolean }
): Promise<Uint8Array> {
  const data = await getDocumentData(summary, limited);
  if (!data) throw new Error("No se encontraron los antecedentes de la matrícula");

  // Con casillas en blanco, las decisiones no forman parte del documento.
  const { commitments, ...identity } = data.compromisos;
  const snapshot =
    doc === "ficha"
      ? data.ficha
      : { ...identity, commitments: blankChoices ? { signer: commitments.signer, signature_date: commitments.signature_date } : commitments };
  const hash = createHash("sha256").update(JSON.stringify([RENDER_REVISION, summary.year, doc, snapshot])).digest("hex");

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("enrollment_files")
    .select("storage_path")
    .eq("enrollment_id", summary.id)
    .eq("doc_type", doc)
    .eq("source", "generado")
    .eq("content_hash", hash)
    .maybeSingle();
  if (existing) {
    const { data: blob } = await supabase.storage.from(BUCKET).download(existing.storage_path);
    if (blob) return new Uint8Array(await blob.arrayBuffer());
  }

  const bytes =
    doc === "ficha"
      ? new Uint8Array(await renderToBuffer(MatriculaFichaDocument({ data: { ...data.ficha, crest: await smallCrest() } })))
      : await buildCompromisos(summary.year, data.compromisos, blankChoices);

  // Si el archivo no se puede guardar, igual se entrega para imprimir: queda como "pendiente de generación".
  if (!existing) {
    const path = `${PRIVATE_FOLDER}/${summary.year}/${summary.id}/${doc}-${randomUUID()}.pdf`;
    const { error: uploadError } = await supabase.storage.from(BUCKET).upload(path, Buffer.from(bytes), { contentType: "application/pdf" });
    if (uploadError) console.error("[documentos] no se pudo guardar la versión", uploadError.message);
    else {
      const { error: insertError } = await supabase.from("enrollment_files").insert({ enrollment_id: summary.id, doc_type: doc, source: "generado", storage_path: path, content_hash: hash });
      if (insertError) console.error("[documentos] no se pudo registrar la versión", insertError.message);
      else
        await supabase.rpc("log_audit", {
          p_action: "emitir_documento_matricula",
          p_module: "matricula",
          p_entity: "enrollments",
          p_entity_id: summary.id,
          p_details: { documento: doc, año: summary.year },
        });
    }
  }
  return bytes;
}

export interface FileEntry {
  id: string;
  docType: AttachmentType;
  source: "generado" | "escaneado";
  createdAt: string;
  author: string;
}

export async function getEnrollmentDocumentation(summary: EnrollmentSummary) {
  const supabase = await createClient();
  const [commitments, files, signatures, history, request, guardians] = await Promise.all([
    getCommitments(summary.id, summary.enrolledAt),
    supabase.from("enrollment_files").select("id, doc_type, source, created_at, profiles(full_name)").eq("enrollment_id", summary.id).order("created_at", { ascending: false }),
    supabase.from("enrollment_signatures").select("*").eq("enrollment_id", summary.id),
    supabase.from("enrollment_commitment_history").select("id, changed_at, note, profiles(full_name)").eq("enrollment_id", summary.id).order("changed_at", { ascending: false }),
    supabase.from("prematricula_requests").select("data").eq("enrollment_id", summary.id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("student_guardians").select("is_primary, is_substitute, guardians(full_name)").eq("student_id", summary.studentId),
  ]);
  if (files.error) throw new Error(`No se pudo leer la documentación: ${files.error.message}`);

  type Named = { profiles: { full_name: string } | null };
  const guardianRows = (guardians.data ?? []) as unknown as { is_primary: boolean; is_substitute: boolean; guardians: { full_name: string } | null }[];
  const answered = (request.data?.data as { image_authorization?: string } | null | undefined)?.image_authorization;

  return {
    commitments,
    files: ((files.data ?? []) as unknown as (EnrollmentFileRow & Named)[]).map(
      (f): FileEntry => ({ id: f.id, docType: f.doc_type, source: f.source, createdAt: f.created_at, author: f.profiles?.full_name ?? "" })
    ),
    signatures: (signatures.data ?? []) as EnrollmentSignatureRow[],
    history: ((history.data ?? []) as unknown as ({ id: string; changed_at: string; note: string | null } & Named)[]).map((h) => ({
      id: h.id,
      changedAt: h.changed_at,
      note: h.note ?? "",
      author: h.profiles?.full_name ?? "",
    })),
    /** Lo que la familia respondió en la pre-matrícula (una sola pregunta general de imágenes): solo se muestra. */
    prematriculaImageAnswer: answered === "autorizo" ? "Autorizo" : answered === "no_autorizo" ? "No autorizo" : "",
    signers: {
      titular: guardianRows.find((g) => g.is_primary)?.guardians?.full_name ?? "",
      suplente: guardianRows.find((g) => g.is_substitute)?.guardians?.full_name ?? "",
    },
  };
}

export interface TrackingRow {
  enrollmentId: string;
  studentId: string;
  name: string;
  courseId: string;
  course: string;
  courseOrder: number;
  recorded: Commitments;
  documents: Record<SignedDocumentType, { generated: boolean; signed: boolean; archived: boolean; scanned: boolean }>;
}

/** Estado documental de todas las matrículas activas de un año (datos reales de la base). */
export async function getDocumentationTracking(academicYearId: string): Promise<TrackingRow[]> {
  const supabase = await createClient();
  type Enrollment = {
    id: string;
    student_id: string;
    course_id: string;
    students: { first_names: string; last_names: string } | null;
    courses: { level: string; letter: string } | null;
  };
  const [enrollments, commitments, files, signatures] = await Promise.all([
    fetchAllRows((from, to) =>
      supabase.from("enrollments").select("id, student_id, course_id, students(first_names, last_names), courses(level, letter)").eq("academic_year_id", academicYearId).eq("status", "activa").order("id").range(from, to)
    ),
    fetchAllRows((from, to) =>
      supabase.from("enrollment_commitments").select("*, enrollments!inner(academic_year_id)").eq("enrollments.academic_year_id", academicYearId).order("enrollment_id").range(from, to)
    ),
    fetchAllRows((from, to) =>
      supabase.from("enrollment_files").select("enrollment_id, doc_type, source, enrollments!inner(academic_year_id)").eq("enrollments.academic_year_id", academicYearId).order("id").range(from, to)
    ),
    fetchAllRows((from, to) =>
      supabase.from("enrollment_signatures").select("*, enrollments!inner(academic_year_id)").eq("enrollments.academic_year_id", academicYearId).order("enrollment_id").range(from, to)
    ),
  ]);

  const byEnrollment = new Map(commitments.map((c) => [c.enrollment_id, c]));
  const fileKeys = new Set(files.map((f) => `${f.enrollment_id}|${f.doc_type}|${f.source}`));
  const signatureKeys = new Map(signatures.map((s) => [`${s.enrollment_id}|${s.doc_type}`, s]));

  return (enrollments as unknown as Enrollment[])
    .map((e) => {
      const state = (doc: SignedDocumentType) => ({
        generated: fileKeys.has(`${e.id}|${doc}|generado`),
        signed: Boolean(signatureKeys.get(`${e.id}|${doc}`)?.signed_at),
        archived: Boolean(signatureKeys.get(`${e.id}|${doc}`)?.archived_at),
        scanned: fileKeys.has(`${e.id}|${doc}|escaneado`),
      });
      return {
        enrollmentId: e.id,
        studentId: e.student_id,
        name: e.students ? `${e.students.last_names}, ${e.students.first_names}` : "—",
        courseId: e.course_id,
        course: e.courses ? `${e.courses.level} ${e.courses.letter}`.trim() : "—",
        courseOrder: levelSortIndex(e.courses?.level ?? ""),
        recorded: toCommitments(byEnrollment.get(e.id)),
        documents: { ficha: state("ficha"), compromisos: state("compromisos") },
      };
    })
    .sort((a, b) => a.courseOrder - b.courseOrder || a.course.localeCompare(b.course, "es") || a.name.localeCompare(b.name, "es"));
}

export function hasCommitmentsDocument(year: number): boolean {
  return Boolean(commitmentsTemplate(year));
}
