"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input, Textarea } from "@/components/ui/Field";
import { createClient } from "@/lib/supabase/client";
import { uploadPrivateFile } from "@/lib/supabase/storage";
import {
  EXTERNAL_ATTESTATION,
  RESOLUTION_LABEL,
  SIMPLE_FIELDS,
  CONFIRMATION_TEXT,
  missingForSimple,
  needsConfirmation,
  type PromotionReason,
  type Resolution,
} from "@/lib/promotion";

/**
 * Registro directo de la resolución. Nada viene decidido ni redactado: cada
 * dato lo escribe o declara quien registra.
 */
export function SimpleResolution({
  studentId,
  yearId,
  caseId,
  detected,
  caseReasons,
  initial,
  hasExternalFile,
  initialExternal,
  confirmationText,
}: {
  studentId: string;
  yearId: string;
  caseId: string | null;
  detected: PromotionReason[];
  caseReasons: PromotionReason[];
  initial: { fields: Record<string, string>; foundations: string; accompaniment: string };
  hasExternalFile: boolean;
  initialExternal: boolean;
  confirmationText?: string;
}) {
  const router = useRouter();
  const [resolution, setResolution] = useState<Resolution | null>(null);
  const [external, setExternal] = useState(initialExternal);
  // La confirmación nunca viene marcada.
  const [fields, setFields] = useState<Record<string, string>>({ ...initial.fields, confirmacion: "" });
  const [foundations, setFoundations] = useState(initial.foundations);
  const [accompaniment, setAccompaniment] = useState(initial.accompaniment);
  const [file, setFile] = useState<File | null>(null);
  const [attested, setAttested] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);

  // Sin incumplimientos detectados, solo cabe el análisis por riesgo (artículo 11).
  const merged = [...new Set([...detected, ...caseReasons])];
  const reasons: PromotionReason[] = merged.length ? merged : ["riesgo"];
  const missing = missingForSimple({ resolution, external, reasons, fields, foundations, accompaniment, hasFile: hasExternalFile || Boolean(file), attested });
  const field = (key: string, value: string) => setFields((f) => ({ ...f, [key]: value }));
  const deciding = resolution === "promovido" || resolution === "repitente";
  const repeating = resolution === "repitente";

  async function register() {
    if (!resolution) return;
    if (deciding && !window.confirm(`¿Registrar como situación final oficial: ${RESOLUTION_LABEL[resolution]}?`)) return;
    setBusy(true);
    setMessage(null);
    try {
      const supabase = createClient();
      let id = caseId;
      if (!id) {
        const { data, error } = await supabase.rpc("open_promotion_case", { p_student_id: studentId, p_year_id: yearId, p_reasons: reasons });
        if (error || !data) throw new Error(error?.message ?? "No se pudo abrir el expediente.");
        id = data;
      }
      if (external && file) {
        const path = await uploadPrivateFile(`promocion/informes/${id}`, file, "case_attachment");
        const { error } = await supabase.from("promotion_files").insert({ case_id: id, kind: "externo", label: `Informe adjunto: ${file.name}`, storage_path: path });
        if (error) throw new Error("No se pudo registrar el informe adjunto.");
        setFile(null);
      }
      const response = await fetch("/plataforma/api/informes/promocion/confirmar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          student_id: studentId,
          academic_year_id: yearId,
          resolution: { status: resolution, mode: external ? "externo" : "simplificado",
            fields: { ...fields, confirmacion: resolution === "promovido" ? fields.confirmacion : "" },
            foundations, accompaniment, attested },
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "No se pudo registrar.");
      setMessage({ error: false, text: "Registrado." });
      router.refresh();
    } catch (e) {
      setMessage({ error: true, text: e instanceof Error ? e.message : "No se pudo registrar." });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <fieldset disabled={busy} className="space-y-4 text-sm text-slate-700">
      <div className="space-y-1.5">
        <p className="font-medium">Decisión</p>
        {(Object.keys(RESOLUTION_LABEL) as Resolution[]).map((value) => (
          <label key={value} className="flex items-center gap-2">
            <input type="radio" name="resolucion" checked={resolution === value} onChange={() => setResolution(value)} />
            {RESOLUTION_LABEL[value]}
          </label>
        ))}
      </div>

      {resolution === "promovido" && needsConfirmation(reasons) && (
        <div className="rounded-lg border border-slate-200 px-3 py-2">
          <label className="flex items-start gap-2 font-medium">
            <input type="checkbox" className="mt-0.5" checked={fields.confirmacion === "si"} onChange={(e) => field("confirmacion", e.target.checked ? "si" : "")} />
            {confirmationText || CONFIRMATION_TEXT}
          </label>
          <p className="mt-1 pl-6 text-xs text-slate-500">El informe del caso puede quedar consignado en la hoja de vida del estudiante.</p>
        </div>
      )}

      <details open={repeating ? true : undefined}>
        <summary className="cursor-pointer font-medium text-brand-700">
          {repeating ? "Respaldo de la repitencia" : "Agregar antecedentes o adjuntar un informe (opcional)"}
        </summary>
        <div className="mt-3 space-y-4">
          <div className="space-y-1.5">
            <p className="font-medium">Respaldo</p>
            <label className="flex items-center gap-2">
              <input type="radio" name="respaldo" checked={!external} onChange={() => setExternal(false)} />
              Completar el informe breve aquí
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" name="respaldo" checked={external} onChange={() => setExternal(true)} />
              Adjuntar un informe individual ya elaborado
            </label>
          </div>

          {repeating && reasons.includes("asistencia") && (
            <div className="grid gap-3 sm:grid-cols-[180px_1fr]">
              <label className="block font-medium">
                Consulta al Consejo
                <Input className="mt-1" type="date" value={fields.consejo_fecha ?? ""} onChange={(e) => field("consejo_fecha", e.target.value)} />
              </label>
              <label className="block font-medium">
                Constancia (número de acta o registro de la reunión)
                <Input className="mt-1" maxLength={300} value={fields.consejo_acta ?? ""} onChange={(e) => field("consejo_acta", e.target.value)} />
              </label>
            </div>
          )}

          {external ? (
            <div className="space-y-2">
              {hasExternalFile && <p className="text-xs text-emerald-700">Ya hay un informe adjunto (ver Documentos).</p>}
              <input type="file" accept=".pdf,.docx,.jpg,.jpeg,.png" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="block text-xs" aria-label="Informe individual elaborado" />
              <label className="flex items-start gap-2">
                <input type="checkbox" className="mt-0.5" checked={attested} onChange={(e) => setAttested(e.target.checked)} />
                {EXTERNAL_ATTESTATION}
              </label>
            </div>
          ) : (
            <div className="space-y-3">
              {SIMPLE_FIELDS.map((f) => (
                <label key={f.key} className="block font-medium">
                  {f.label}
                  <Textarea className="mt-1 min-h-16" rows={3} maxLength={3000} value={fields[f.key] ?? ""} onChange={(e) => field(f.key, e.target.value)} />
                </label>
              ))}
              <label className="block font-medium">
                Fundamento de la decisión
                <Textarea className="mt-1" rows={4} maxLength={5000} value={foundations} onChange={(e) => setFoundations(e.target.value)} />
              </label>
              <label className="block font-medium">
                Medidas de acompañamiento para el siguiente año escolar
                <Textarea className="mt-1" rows={3} maxLength={2000} value={accompaniment} onChange={(e) => setAccompaniment(e.target.value)} />
              </label>
            </div>
          )}
        </div>
      </details>

      {deciding && missing.length > 0 && (
        <div className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
          <p className="font-medium">Para registrar la decisión falta:</p>
          <ul className="mt-1 list-disc pl-4">
            {missing.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </div>
      )}

      <Button type="button" size="sm" disabled={!resolution || missing.length > 0} onClick={() => void register()}>
        <CheckCircle2 className="h-4 w-4" /> {busy ? "Registrando…" : resolution === "pendiente" ? "Dejar pendiente" : "Registrar resolución"}
      </Button>
      {message && <p className={`text-xs ${message.error ? "text-red-700" : "text-emerald-700"}`}>{message.text}</p>}
    </fieldset>
  );
}

export function ReopenButton({ caseId }: { caseId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      disabled={busy}
      onClick={async () => {
        const note = window.prompt(
          "Se quitará la situación final y se anulará el Informe de Cierre emitido con ella.\n\nEscribe el motivo (queda en el historial):"
        );
        if (!note?.trim()) return;
        setBusy(true);
        const { error } = await createClient().rpc("reopen_promotion_case", { p_case_id: caseId, p_note: note });
        setBusy(false);
        if (error) window.alert(error.message);
        else router.refresh();
      }}
    >
      <RotateCcw className="h-4 w-4" /> Deshacer resolución
    </Button>
  );
}
