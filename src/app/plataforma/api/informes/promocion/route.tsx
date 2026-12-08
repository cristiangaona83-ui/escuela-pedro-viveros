import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";
import { createClient } from "@/lib/supabase/server";
import { PromotionReportDocument, type PromotionReportProps } from "@/lib/pdf/PromotionReportDocument";
import { getCaseDetail, getRegulationForYear, getStudentPromotion, getUtpHead, snapshotOf, type CaseSnapshot } from "@/services/promotion";
import { getHomeroomTeacherName } from "@/services/students";
import { getInstitutionalProfile } from "@/services/school-config";
import { DEFAULT_REFS, PROMOTION_MANAGER_ROLES, type RegulationRefs } from "@/lib/promotion";
import { getSessionContext } from "@/features/auth/session";
import { canWrite } from "@/features/auth/can";

export const runtime = "nodejs";

const BUCKET = "archivos-internos";

function pdf(body: ArrayBuffer | Uint8Array, name: string) {
  return new NextResponse(new Uint8Array(body), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${name}.pdf"`, "Cache-Control": "no-store" },
  });
}

/** Informe individual de análisis de promoción. Reservado a Dirección y UTP. */
export async function POST(request: Request) {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!canWrite(session.roles, PROMOTION_MANAGER_ROLES)) {
    return NextResponse.json({ error: "Este informe es reservado de Dirección y UTP" }, { status: 403 });
  }
  const supabase = await createClient();

  const { student_id, academic_year_id } = await request.json();
  if (!student_id || !academic_year_id) return NextResponse.json({ error: "Datos incompletos" }, { status: 400 });
  const { data: year } = await supabase.from("academic_years").select("year").eq("id", academic_year_id).maybeSingle();
  if (!year) return NextResponse.json({ error: "Año no encontrado" }, { status: 404 });

  const row = await getStudentPromotion(student_id, academic_year_id, year.year);
  const found = row?.case;
  if (!row || !found) return NextResponse.json({ error: "Primero abre el análisis de este estudiante" }, { status: 400 });

  if (found.report_mode === "externo") {
    return NextResponse.json({ error: "El informe de este caso es el documento adjunto (ver Documentos en su expediente)" }, { status: 400 });
  }

  const resolved = found.status === "resuelto" && found.decision && found.confirmed_at;
  // Con resolución confirmada se usan los antecedentes fijados en ese momento.
  const stored = resolved ? (found.snapshot as unknown as CaseSnapshot & { reglamento?: { version_label: string; refs: Partial<RegulationRefs> } }) : null;
  const [detail, profile, utpHead, homeroom, current] = await Promise.all([
    getCaseDetail(found.id),
    getInstitutionalProfile(),
    getUtpHead(),
    getHomeroomTeacherName(row.courseId),
    getRegulationForYear(year.year),
  ]);

  const props: Omit<PromotionReportProps, "folio" | "controlCode" | "issuedAt"> = {
    year: year.year,
    profile,
    utpHead,
    snapshot: stored?.rows ? stored : snapshotOf(row, homeroom),
    simplified: found.report_mode === "simplificado",
    causes: found.causes,
    fields: found.fields,
    resolution: resolved ? { decision: found.decision!, confirmedAt: found.confirmed_at! } : null,
    proposed: found.decision,
    foundations: found.foundations,
    accompaniment: row.accompaniment?.plan ?? {},
    authorization: row.accompaniment?.guardian_authorization ?? "pendiente",
    authorizationDate: row.accompaniment?.authorization_date ?? null,
    contributions: detail.contributions,
    attachments: detail.files.filter((f) => f.kind === "respaldo").map((f) => f.label),
    regulation: stored?.reglamento
      ? { versionLabel: stored.reglamento.version_label, refs: { ...DEFAULT_REFS, ...stored.reglamento.refs } }
      : current
        ? { versionLabel: current.versionLabel, refs: current.refs }
        : null,
  };

  const issuedAt = new Date().toISOString();
  if (!resolved) {
    return pdf(await renderToBuffer(PromotionReportDocument({ ...props, folio: null, controlCode: null, issuedAt })), "borrador-analisis-promocion");
  }

  // Mismo contenido, mismo documento: no se consume un folio nuevo al reimprimir.
  const hash = createHash("sha256")
    .update(JSON.stringify({ ...props, profile: [profile.director, profile.directorTitle, profile.name] }))
    .digest("hex");
  const issued = detail.files.find((f) => f.kind === "informe" && f.hash === hash);
  if (issued) {
    const { data: file } = await supabase.storage.from(BUCKET).download(issued.path);
    if (!file) return NextResponse.json({ error: "No se pudo abrir el informe archivado" }, { status: 500 });
    return pdf(await file.arrayBuffer(), `analisis-promocion-${issued.folio}`);
  }

  const { data: folio, error: folioError } = await supabase.rpc("next_certificate_folio", { p_cert_type: "analisis_promocion", p_year: year.year });
  if (folioError || !folio) return NextResponse.json({ error: "No se pudo generar el folio" }, { status: 500 });

  const buffer = await renderToBuffer(PromotionReportDocument({ ...props, folio, controlCode: hash.slice(0, 12).toUpperCase(), issuedAt }));

  // Se archiva antes de entregar: todo informe emitido queda en el historial.
  const path = `promocion/informes/${found.id}/${crypto.randomUUID()}.pdf`;
  const { error: uploadError } = await supabase.storage.from(BUCKET).upload(path, new Uint8Array(buffer), { contentType: "application/pdf", upsert: false });
  if (uploadError) return NextResponse.json({ error: "No se pudo archivar el informe" }, { status: 500 });
  const { error: insertError } = await supabase.from("promotion_files").insert({
    case_id: found.id,
    kind: "informe",
    label: `Informe individual ${folio}`,
    storage_path: path,
    folio,
    content_hash: hash,
    created_by: session.userId,
  });
  if (insertError) return NextResponse.json({ error: "No se pudo registrar el informe emitido" }, { status: 500 });
  await supabase.rpc("log_audit", {
    p_action: "emitir_informe",
    p_module: "informes",
    p_entity: "promotion_cases",
    p_entity_id: found.id,
    p_details: { folio, cert_type: "analisis_promocion" },
  });

  return pdf(buffer, `analisis-promocion-${folio}`);
}
