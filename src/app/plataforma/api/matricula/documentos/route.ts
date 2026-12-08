import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/features/auth/session";
import { canWrite } from "@/features/auth/can";
import { DOCUMENT_ROLES, emitDocument, getEnrollmentSummary } from "@/services/enrollment-documents";
import { mergePdfs } from "@/lib/pdf/compromisos-overlay";
import { commitmentsTemplate } from "@/config/enrollment-documents";
import { slugify } from "@/lib/utils";

export const runtime = "nodejs";

const CONTENT_TYPES: Record<string, string> = { pdf: "application/pdf", jpg: "image/jpeg", png: "image/png" };

function fileResponse(bytes: Uint8Array, type: string, name: string, download: boolean) {
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "Content-Type": type,
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
}

/**
 * Documentación personalizada de una matrícula. Siempre exige sesión y rol: no
 * se entregan enlaces públicos.
 *  - GET ?enrollment=<id>&doc=ficha|compromisos|completo[&manual=1][&download=1]
 *  - GET ?file=<id>[&download=1]   una versión emitida o un documento escaneado.
 */
export async function GET(request: Request) {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!canWrite(session.roles, [...DOCUMENT_ROLES])) return NextResponse.json({ error: "No tienes permiso para ver esta documentación" }, { status: 403 });

  const { searchParams } = new URL(request.url);
  const download = searchParams.get("download") === "1";

  const fileId = searchParams.get("file");
  if (fileId) {
    const supabase = await createClient();
    const { data: file } = await supabase.from("enrollment_files").select("doc_type, source, storage_path, created_at").eq("id", fileId).maybeSingle();
    if (!file) return NextResponse.json({ error: "Archivo no encontrado" }, { status: 404 });
    const { data: blob } = await supabase.storage.from("archivos-internos").download(file.storage_path);
    if (!blob) return NextResponse.json({ error: "No se pudo leer el archivo" }, { status: 502 });
    const extension = file.storage_path.split(".").pop() ?? "pdf";
    return fileResponse(
      new Uint8Array(await blob.arrayBuffer()),
      CONTENT_TYPES[extension] ?? "application/octet-stream",
      `${file.doc_type}-${file.source}-${file.created_at.slice(0, 10)}.${extension}`,
      download
    );
  }

  const enrollmentId = searchParams.get("enrollment");
  const doc = searchParams.get("doc");
  if (!enrollmentId || (doc !== "ficha" && doc !== "compromisos" && doc !== "completo")) {
    return NextResponse.json({ error: "Datos incompletos" }, { status: 400 });
  }
  const summary = await getEnrollmentSummary(enrollmentId);
  if (!summary) return NextResponse.json({ error: "Matrícula no encontrada" }, { status: 404 });
  if (doc !== "ficha" && !commitmentsTemplate(summary.year)) {
    return NextResponse.json({ error: `El año ${summary.year} no tiene documento de compromisos` }, { status: 400 });
  }

  // Quien es únicamente Inspectoría no ve el RUN de los apoderados (mismo criterio del resto del módulo).
  const limited = session.roles.includes("inspectoria_general") && !session.roles.some((r) => ["director", "utp", "administrativo", "superadmin"].includes(r));
  const options = { limited, blankChoices: searchParams.get("manual") === "1" };

  try {
    // Orden del paquete: ficha y luego compromisos y autorizaciones.
    const bytes =
      doc === "completo"
        ? await mergePdfs([await emitDocument(summary, "ficha", options), await emitDocument(summary, "compromisos", options)])
        : await emitDocument(summary, doc, options);
    const label = { ficha: "ficha-matricula", compromisos: "compromisos-autorizaciones", completo: "documentacion-matricula" }[doc];
    return fileResponse(bytes, "application/pdf", `${label}-${summary.year}-${slugify(summary.studentName)}.pdf`, download);
  } catch (error) {
    console.error("[documentos] error al generar", error);
    return NextResponse.json({ error: "No se pudo generar el documento. La matrícula no se ve afectada: vuelve a intentarlo." }, { status: 500 });
  }
}
