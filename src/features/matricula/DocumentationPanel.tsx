"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Download, Eye, Printer, Save, Upload } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { uploadPrivateFile } from "@/lib/supabase/storage";
import { Button, buttonClassName } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Card, CardBody } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/Field";
import { ATTACHMENT_TYPES, SIGNED_DOCUMENTS, type AttachmentType, type Commitments, type SignedDocumentType } from "@/lib/commitments";
import { formatDate } from "@/lib/utils";
import { CommitmentsFields } from "./CommitmentsFields";
import type { FileEntry } from "@/services/enrollment-documents";
import type { EnrollmentSignatureRow } from "@/types/database";

type Doc = SignedDocumentType | "completo";

const dateTime = (iso: string) => new Date(iso).toLocaleString("es-CL", { dateStyle: "short", timeStyle: "short", timeZone: "America/Santiago" });

export function DocumentationPanel({
  enrollmentId,
  year,
  templatePath,
  commitments,
  signers,
  prematriculaImageAnswer,
  files,
  signatures,
  history,
  autoPreview,
}: {
  enrollmentId: string;
  year: number;
  /** null: el año no tiene documento de compromisos (solo ficha). */
  templatePath: string | null;
  commitments: { recorded: boolean; values: Commitments };
  signers: { titular: string; suplente: string };
  prematriculaImageAnswer: string;
  files: FileEntry[];
  signatures: EnrollmentSignatureRow[];
  history: { id: string; changedAt: string; note: string; author: string }[];
  autoPreview: boolean;
}) {
  const router = useRouter();
  const [manual, setManual] = useState(false);
  const [preview, setPreview] = useState<{ url: string; title: string; print: boolean } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ message: string; retry?: { doc: Doc; mode: "view" | "print" | "download" } } | null>(null);
  const [values, setValues] = useState(commitments.values);
  const [note, setNote] = useState("");
  const [verified, setVerified] = useState(false);
  // Solo al cambiar a suplente: si ya estaba guardado así, se verificó antes.
  const needsVerification = values.signer === "suplente" && commitments.values.signer !== "suplente";
  const [busy, setBusy] = useState(false);
  const [attachType, setAttachType] = useState<AttachmentType>(templatePath ? "compromisos" : "ficha");
  const frame = useRef<HTMLIFrameElement>(null);
  const dirty = JSON.stringify(values) !== JSON.stringify(commitments.values);

  const url = useCallback(
    (doc: Doc, download = false) => `/plataforma/api/matricula/documentos?enrollment=${enrollmentId}&doc=${doc}${manual ? "&manual=1" : ""}${download ? "&download=1" : ""}`,
    [enrollmentId, manual]
  );

  /** Se descarga primero: así un error se puede mostrar y reintentar sin tocar la matrícula. */
  const open = useCallback(
    async (doc: Doc, mode: "view" | "print" | "download") => {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch(url(doc), { cache: "no-store" });
        if (!response.ok) throw new Error((await response.json().catch(() => null))?.error ?? "No se pudo generar el documento.");
        const blobUrl = URL.createObjectURL(await response.blob());
        const title = doc === "completo" ? "Documentación completa" : SIGNED_DOCUMENTS.find((d) => d.type === doc)!.label;
        if (mode === "download") {
          const link = document.createElement("a");
          link.href = blobUrl;
          link.download = response.headers.get("Content-Disposition")?.match(/filename="(.+)"/)?.[1] ?? "documento.pdf";
          link.click();
          setTimeout(() => URL.revokeObjectURL(blobUrl), 10_000);
        } else {
          setPreview({ url: blobUrl, title, print: mode === "print" });
        }
        router.refresh();
      } catch (e) {
        setError({ message: e instanceof Error ? e.message : "No se pudo generar el documento.", retry: { doc, mode } });
      } finally {
        setLoading(false);
      }
    },
    [url, router]
  );

  const started = useRef(false);
  useEffect(() => {
    if (!autoPreview || started.current) return;
    // Una sola vez: se marca al dispararse, no al programarse.
    const timer = setTimeout(() => {
      started.current = true;
      open(templatePath ? "completo" : "ficha", "view");
    }, 0);
    return () => clearTimeout(timer);
  }, [autoPreview, open, templatePath]);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview.url);
  }, [preview]);

  async function saveCommitments() {
    if (needsVerification && !verified) return setError({ message: "Confirma en la tarjeta 01 que verificaste las atribuciones del apoderado/a suplente." });
    setBusy(true);
    setError(null);
    const { error: rpcError } = await createClient().rpc("save_enrollment_commitments", { p_enrollment_id: enrollmentId, p: { ...values },
      p_note: [needsVerification ? "Atribuciones del apoderado/a suplente verificadas" : "", note].filter(Boolean).join(" · ") || null,
    });
    setBusy(false);
    if (rpcError) return setError({ message: "No se pudieron guardar las decisiones. Inténtalo de nuevo." });
    setNote("");
    router.refresh();
  }

  async function setSignature(doc: SignedDocumentType, step: "firmado" | "archivado", done: boolean) {
    if (!done && !window.confirm(step === "firmado" ? "¿Anular el registro de firma de este documento?" : "¿Quitar la marca de archivado?")) return;
    setBusy(true);
    setError(null);
    const { error: rpcError } = await createClient().rpc("set_enrollment_signature", { p_enrollment_id: enrollmentId, p_doc_type: doc, p_step: step, p_done: done });
    setBusy(false);
    if (rpcError) return setError({ message: rpcError.message || "No se pudo guardar el estado." });
    router.refresh();
  }

  async function attach(file: File) {
    setBusy(true);
    setError(null);
    try {
      const path = await uploadPrivateFile(`matricula/${year}/${enrollmentId}`, file, "seguro_escolar_document");
      const { error: insertError } = await createClient().from("enrollment_files").insert({ enrollment_id: enrollmentId, doc_type: attachType, source: "escaneado", storage_path: path });
      if (insertError) throw new Error("El archivo subió, pero no se pudo registrar. Inténtalo de nuevo.");
      router.refresh();
    } catch (e) {
      setError({ message: e instanceof Error ? e.message : "No se pudo adjuntar el archivo." });
    }
    setBusy(false);
  }

  const documents = SIGNED_DOCUMENTS.filter((d) => d.type === "ficha" || templatePath);

  return (
    <div className="space-y-6">
      {error && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
          <AlertCircle className="h-4 w-4 shrink-0" /> {error.message}
          {error.retry && (
            <button type="button" onClick={() => open(error.retry!.doc, error.retry!.mode)} className="font-semibold underline">
              Reintentar
            </button>
          )}
        </div>
      )}

      {templatePath && (
        <Card>
          <CardBody className="space-y-4">
            <h2 className="text-lg font-semibold text-slate-900">Compromisos y autorizaciones institucionales</h2>
            <CommitmentsFields value={values} onChange={setValues} templatePath={templatePath} signers={signers}
              prematriculaImageAnswer={prematriculaImageAnswer}
              verification={needsVerification ? { checked: verified, onChange: setVerified } : undefined}
            />
            <div className="flex flex-wrap items-end gap-3 border-t border-slate-100 pt-4">
              {commitments.recorded && (
                <div className="min-w-56 flex-1">
                  <Input aria-label="Motivo del cambio" placeholder="Motivo del cambio o revocación (opcional)" value={note} onChange={(e) => setNote(e.target.value)} />
                </div>
              )}
              <Button type="button" size="sm" onClick={saveCommitments} disabled={busy || (commitments.recorded && !dirty)}>
                <Save className="h-4 w-4" /> Guardar decisiones
              </Button>
              {dirty && <span className="text-xs font-medium text-amber-700">Hay cambios sin guardar: no saldrán en la impresión.</span>}
            </div>
            {history.length > 0 && (
              <details className="text-sm text-slate-600">
                <summary className="cursor-pointer text-xs font-medium text-slate-500">Historial de cambios ({history.length})</summary>
                <ul className="mt-2 space-y-1 text-xs">
                  {history.map((h) => (
                    <li key={h.id}>
                      {dateTime(h.changedAt)} · {h.author || "—"}
                      {h.note ? ` · ${h.note}` : ""}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </CardBody>
        </Card>
      )}

      <Card>
        <CardBody className="space-y-4">
          <h2 className="text-lg font-semibold text-slate-900">Documentación de matrícula</h2>

          {templatePath && (
            <>
              <label className="flex cursor-pointer items-start gap-2 text-sm text-slate-700">
                <input type="checkbox" checked={manual} onChange={(e) => setManual(e.target.checked)} className="mt-0.5 h-4 w-4 rounded border-slate-300" />
                Dejar las casillas de autorizaciones en blanco, para que el apoderado/a las marque a mano
              </label>
              <div className="flex flex-wrap gap-3">
                <Button type="button" onClick={() => open("completo", "print")} disabled={loading}>
                  <Printer className="h-4 w-4" /> {loading ? "Generando…" : "Imprimir documentación completa"}
                </Button>
                <Button type="button" variant="secondary" onClick={() => open("completo", "download")} disabled={loading}>
                  <Download className="h-4 w-4" /> Descargar documentación completa
                </Button>
              </div>
              <p className="text-xs text-slate-500">Imprime a una sola cara, para que cada documento quede en hojas separadas.</p>
            </>
          )}

          <ul className="divide-y divide-slate-100 border-t border-slate-100">
            {documents.map((d) => {
              const signature = signatures.find((s) => s.doc_type === d.type);
              const versions = files.filter((f) => f.docType === d.type && f.source === "generado");
              const scanned = files.some((f) => f.docType === d.type && f.source === "escaneado");
              const changedAfterSignature = Boolean(signature?.signed_at && versions[0] && versions[0].createdAt > signature.signed_at);
              return (
                <li key={d.type} className="space-y-2 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-slate-800">{d.label}</span>
                    {!versions.length && !signature?.signed_at && <Badge tone="neutral">Pendiente de generación</Badge>}
                    {versions.length > 0 && <Badge tone="brand">Generado</Badge>}
                    {signature?.signed_at ? <Badge tone="success">Firmado {formatDate(signature.signed_at)}</Badge> : <Badge tone="warning">Pendiente de firma</Badge>}
                    {signature?.archived_at && <Badge tone="success">Archivado físicamente</Badge>}
                    {scanned && <Badge tone="success">Digitalizado</Badge>}
                  </div>
                  {changedAfterSignature && <p className="text-xs text-amber-700">Se emitió una versión posterior a la firma: la versión firmada se conserva en el historial.</p>}
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => open(d.type, "view")} disabled={loading} className={buttonClassName("secondary", "sm")}>
                      <Eye className="h-4 w-4" /> Visualizar
                    </button>
                    <button type="button" onClick={() => open(d.type, "print")} disabled={loading} className={buttonClassName("secondary", "sm")}>
                      <Printer className="h-4 w-4" /> {versions.length ? "Reimprimir" : "Imprimir"}
                    </button>
                    <button type="button" onClick={() => setSignature(d.type, "firmado", !signature?.signed_at)} disabled={busy} className={buttonClassName("secondary", "sm")}>
                      {signature?.signed_at ? "Anular firma" : "Registrar firma"}
                    </button>
                    {signature?.signed_at && (
                      <button type="button" onClick={() => setSignature(d.type, "archivado", !signature.archived_at)} disabled={busy} className={buttonClassName("secondary", "sm")}>
                        {signature.archived_at ? "Quitar archivado" : "Marcar archivado"}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="space-y-2 border-t border-slate-100 pt-3">
            <p className="text-sm font-medium text-slate-700">Adjuntar documento firmado o escaneado (PDF, JPG o PNG)</p>
            <div className="flex flex-wrap items-center gap-3">
              <div className="w-72 max-w-full">
                <Select aria-label="Tipo de documento" value={attachType} onChange={(e) => setAttachType(e.target.value as AttachmentType)}>
                  {ATTACHMENT_TYPES.filter((t) => t.type !== "compromisos" || templatePath).map((t) => (
                    <option key={t.type} value={t.type}>{t.label}</option>
                  ))}
                </Select>
              </div>
              <label className={buttonClassName("secondary", "sm") + " cursor-pointer"}>
                <Upload className="h-4 w-4" /> {busy ? "Subiendo…" : "Elegir archivo"}
                <input
                  type="file"
                  accept="application/pdf,image/jpeg,image/png"
                  className="sr-only"
                  disabled={busy}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) attach(file);
                  }}
                />
              </label>
            </div>
          </div>

          {files.length > 0 && (
            <details className="border-t border-slate-100 pt-3">
              <summary className="cursor-pointer text-sm font-medium text-slate-700">Versiones emitidas y archivos adjuntos ({files.length})</summary>
              <ul className="mt-2 divide-y divide-slate-100 text-xs text-slate-600">
                {files.map((f) => (
                  <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                    <span>
                      {ATTACHMENT_TYPES.find((t) => t.type === f.docType)?.label} · {f.source === "generado" ? "versión emitida" : "adjunto escaneado"} · {dateTime(f.createdAt)}
                      {f.author ? ` · ${f.author}` : ""}
                      {signatures.some((s) => s.signed_file_id === f.id) ? " · versión firmada" : ""}
                    </span>
                    <a href={`/plataforma/api/matricula/documentos?file=${f.id}`} target="_blank" rel="noopener noreferrer" className="font-medium text-brand-700 hover:underline">
                      Abrir
                    </a>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </CardBody>
      </Card>

      {preview && (
        <Card>
          <CardBody className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold text-slate-900">Vista previa · {preview.title}</h2>
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" onClick={() => frame.current?.contentWindow?.print()}>
                  <Printer className="h-4 w-4" /> Imprimir
                </Button>
                <a href={preview.url} target="_blank" rel="noopener noreferrer" className={buttonClassName("secondary", "sm")}>
                  Abrir en otra pestaña
                </a>
              </div>
            </div>
            <iframe
              key={preview.url}
              ref={frame}
              src={preview.url}
              title={preview.title}
              className="h-[75vh] w-full rounded-lg border border-slate-200"
              onLoad={() => {
                frame.current?.scrollIntoView({ behavior: "smooth", block: "center" });
                if (preview.print) frame.current?.contentWindow?.print();
              }}
            />
          </CardBody>
        </Card>
      )}
    </div>
  );
}
