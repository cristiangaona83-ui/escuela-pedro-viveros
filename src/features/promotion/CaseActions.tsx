"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, FolderOpen, Loader2, Paperclip } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input, Textarea, Select } from "@/components/ui/Field";
import { createClient } from "@/lib/supabase/client";
import { FileValidationError, getSignedUrl, uploadPrivateFile } from "@/lib/supabase/storage";
import { requestPdf } from "@/lib/download-pdf";
import {
  ACCOMPANIMENT_FIELDS,
  AREA_LABEL,
  AUTHORIZATION_LABEL,
  REASON_LABEL,
  type Authorization,
  type ContributionArea,
  type PromotionReason,
} from "@/lib/promotion";

/** Abre el expediente. Los motivos detectados vienen marcados; el riesgo lo señala el equipo. */
export function OpenCaseForm({ studentId, yearId, detected }: { studentId: string; yearId: string; detected: PromotionReason[] }) {
  const router = useRouter();
  const [risk, setRisk] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reasons: PromotionReason[] = risk ? [...detected, "riesgo"] : detected;

  async function open() {
    setSaving(true);
    setError(null);
    const { error: dbError } = await createClient().rpc("open_promotion_case", { p_student_id: studentId, p_year_id: yearId, p_reasons: reasons });
    setSaving(false);
    if (dbError) setError(dbError.message);
    else router.refresh();
  }

  return (
    <div className="space-y-3 text-sm">
      {detected.map((r) => (
        <p key={r} className="text-slate-700">
          • {REASON_LABEL[r]}
        </p>
      ))}
      <label className="flex items-start gap-2 text-slate-700">
        <input type="checkbox" className="mt-0.5" checked={risk} onChange={(e) => setRisk(e.target.checked)} />
        {REASON_LABEL.riesgo} (artículo 11: aunque cumpla los requisitos, su calificación pone en riesgo la continuidad).
      </label>
      <Button type="button" size="sm" disabled={saving || reasons.length === 0} onClick={() => void open()}>
        <FolderOpen className="h-4 w-4" /> {saving ? "Abriendo…" : "Abrir análisis"}
      </Button>
      {error && <p className="text-xs text-red-700">{error}</p>}
    </div>
  );
}

export function ReportPdfButton({ studentId, yearId, label = "Generar PDF", className }: { studentId: string; yearId: string; label?: string; className?: string }) {
  const [loading, setLoading] = useState(false);
  return (
    <button
      type="button"
      disabled={loading}
      className={className ?? "inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline disabled:opacity-50"}
      onClick={async () => {
        setLoading(true);
        const result = await requestPdf("/plataforma/api/informes/promocion", { student_id: studentId, academic_year_id: yearId });
        setLoading(false);
        if (!result.ok) window.alert(result.error);
      }}
    >
      {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />} {label}
    </button>
  );
}

export function PrivateFileButton({ path, label }: { path: string; label: string }) {
  return (
    <button
      type="button"
      className="inline-flex items-center gap-1 text-left text-xs font-medium text-brand-700 hover:underline"
      onClick={async () => {
        const url = await getSignedUrl(path);
        if (url) window.open(url, "_blank");
        else window.alert("No se pudo abrir el archivo.");
      }}
    >
      <Paperclip className="h-3.5 w-3.5 shrink-0" /> {label}
    </button>
  );
}

export function AttachmentForm({ caseId }: { caseId: string }) {
  const router = useRouter();
  const [label, setLabel] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [key, setKey] = useState(0);

  async function upload() {
    if (!file || !label.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const path = await uploadPrivateFile(`promocion/respaldos/${caseId}`, file, "case_attachment");
      const supabase = createClient();
      const { error: dbError } = await supabase.from("promotion_files").insert({ case_id: caseId, kind: "respaldo", label: label.trim(), storage_path: path });
      if (dbError) throw new Error("No se pudo registrar el documento.");
      setLabel("");
      setFile(null);
      setKey((k) => k + 1);
      router.refresh();
    } catch (e) {
      setError(e instanceof FileValidationError || e instanceof Error ? e.message : "No se pudo subir el documento.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-2">
      <Input value={label} maxLength={150} onChange={(e) => setLabel(e.target.value)} placeholder="Descripción del documento (ej. certificado médico de abril)" aria-label="Descripción del documento" />
      <input key={key} type="file" accept=".pdf,.docx,.jpg,.jpeg,.png" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="block text-xs text-slate-600" aria-label="Archivo de respaldo" />
      <Button type="button" variant="secondary" size="sm" disabled={saving || !file || !label.trim()} onClick={() => void upload()}>
        {saving ? "Subiendo…" : "Adjuntar respaldo"}
      </Button>
      {error && <p className="text-xs text-red-700">{error}</p>}
    </div>
  );
}

/** Aporte de quien colabora. Queda firmado con su usuario y no se puede editar después. */
export function ContributionForm({ caseId, areas }: { caseId: string; areas: ContributionArea[] }) {
  const router = useRouter();
  const [area, setArea] = useState<ContributionArea>(areas[0]);
  const [content, setContent] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    setSaving(true);
    setError(null);
    const { error: dbError } = await createClient().from("promotion_contributions").insert({ case_id: caseId, area, content: content.trim() });
    setSaving(false);
    if (dbError) {
      setError("No tienes permiso para aportar en este caso o no se pudo guardar.");
      return;
    }
    setContent("");
    router.refresh();
  }

  return (
    <div className="space-y-2">
      {areas.length > 1 && (
        <Select value={area} onChange={(e) => setArea(e.target.value as ContributionArea)} aria-label="Área del aporte">
          {areas.map((a) => (
            <option key={a} value={a}>
              {AREA_LABEL[a]}
            </option>
          ))}
        </Select>
      )}
      <Textarea rows={3} maxLength={3000} value={content} onChange={(e) => setContent(e.target.value)} placeholder="Antecedente que aporta al análisis" aria-label="Aporte" />
      <Button type="button" variant="secondary" size="sm" disabled={saving || !content.trim()} onClick={() => void send()}>
        {saving ? "Guardando…" : "Agregar aporte"}
      </Button>
      {error && <p className="text-xs text-red-700">{error}</p>}
    </div>
  );
}

export function AccompanimentForm({
  caseId,
  plan,
  authorization,
  authorizationDate,
  canEdit,
}: {
  caseId: string;
  plan: Record<string, string>;
  authorization: Authorization;
  authorizationDate: string | null;
  canEdit: boolean;
}) {
  const router = useRouter();
  const [values, setValues] = useState(plan);
  const [auth, setAuth] = useState(authorization);
  const [date, setDate] = useState(authorizationDate ?? "");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function save() {
    setSaving(true);
    setMessage(null);
    const { error } = await createClient().rpc("save_promotion_accompaniment", { p_case_id: caseId, p_plan: values, p_authorization: auth, p_date: date || null });
    setSaving(false);
    setMessage(error ? error.message : "Acompañamiento guardado.");
    if (!error) router.refresh();
  }

  return (
    <fieldset disabled={!canEdit} className="space-y-3">
      {ACCOMPANIMENT_FIELDS.map((f) => (
        <label key={f.key} className="block text-sm font-medium text-slate-700">
          {f.label} {f.required && <span className="text-accent-600">*</span>}
          {f.type ? (
            <Input className="mt-1" type={f.type === "date" ? "date" : "text"} value={values[f.key] ?? ""} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} />
          ) : (
            <Textarea className="mt-1 min-h-16" rows={2} maxLength={2000} value={values[f.key] ?? ""} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} />
          )}
        </label>
      ))}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-medium text-slate-700">
          Autorización del apoderado/a
          <Select className="mt-1" value={auth} onChange={(e) => setAuth(e.target.value as Authorization)}>
            {Object.entries(AUTHORIZATION_LABEL).map(([value, text]) => (
              <option key={value} value={value}>
                {text}
              </option>
            ))}
          </Select>
        </label>
        <label className="block text-sm font-medium text-slate-700">
          Fecha de la respuesta
          <Input className="mt-1" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
      </div>
      {canEdit && (
        <Button type="button" size="sm" disabled={saving} onClick={() => void save()}>
          {saving ? "Guardando…" : "Guardar acompañamiento"}
        </Button>
      )}
      {message && <p className="text-xs text-slate-600">{message}</p>}
    </fieldset>
  );
}
