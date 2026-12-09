"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, RotateCcw, Save } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card, CardBody } from "@/components/ui/Card";
import { Input, Textarea, Select } from "@/components/ui/Field";
import { createClient } from "@/lib/supabase/client";
import {
  ATTENDANCE_CAUSES,
  CASE_SECTIONS,
  REASON_LABEL,
  missingForResolution,
  type CaseStatus,
  type FinalSituation,
  type PromotionReason,
} from "@/lib/promotion";

export interface CaseValues {
  reasons: PromotionReason[];
  collaborators: string[];
  causes: string[];
  fields: Record<string, string>;
  decision: FinalSituation | null;
  foundations: string;
}

const toggle = <T,>(list: T[], value: T) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);

export function CaseEditor({
  caseId,
  studentId,
  yearId,
  status,
  initial,
  detected,
  accompaniment,
  canConfirm,
  canReopen,
}: {
  caseId: string;
  studentId: string;
  yearId: string;
  status: CaseStatus;
  initial: CaseValues;
  detected: PromotionReason[];
  accompaniment: Record<string, string>;
  canConfirm: boolean;
  canReopen: boolean;
}) {
  const router = useRouter();
  const [values, setValues] = useState<CaseValues>(initial);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);
  const locked = status === "resuelto";

  const reasons = [...new Set([...detected, ...values.reasons])];
  const missing = missingForResolution({ reasons, fields: values.fields, decision: values.decision, foundations: values.foundations, accompaniment });

  const change = (patch: Partial<CaseValues>) => {
    setValues((v) => ({ ...v, ...patch }));
    setDirty(true);
    setMessage(null);
  };
  const field = (key: string, value: string) => change({ fields: { ...values.fields, [key]: value } });

  async function save() {
    setBusy(true);
    const { error } = await createClient().rpc("save_promotion_case", { p_case_id: caseId, p: { ...values, reasons } });
    setBusy(false);
    if (error) {
      setMessage({ error: true, text: error.message });
      return;
    }
    setDirty(false);
    setMessage({ error: false, text: "Análisis guardado." });
    router.refresh();
  }

  async function confirm() {
    if (!window.confirm(`¿Confirmar la resolución como ${values.decision === "promovido" ? "PROMOVIDO/A" : "REPROBADO/A"}?\n\nQuedará registrada como situación final oficial.`)) return;
    setBusy(true);
    const response = await fetch("/plataforma/api/informes/promocion/confirmar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ student_id: studentId, academic_year_id: yearId }),
    });
    const data = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) setMessage({ error: true, text: data.error ?? "No se pudo confirmar." });
    else router.refresh();
  }

  async function reopen() {
    const note = window.prompt("Se quitará la situación final y se anulará el Informe de Cierre emitido con ella.\n\nEscribe el motivo (queda en el historial):");
    if (!note?.trim()) return;
    setBusy(true);
    const { error } = await createClient().rpc("reopen_promotion_case", { p_case_id: caseId, p_note: note });
    setBusy(false);
    if (error) setMessage({ error: true, text: error.message });
    else router.refresh();
  }

  return (
    <fieldset disabled={busy} className="space-y-4">
      <Card>
        <CardBody>
          <h2 className="text-base font-semibold text-slate-900">Motivo del análisis y colaboración</h2>
          <div className="mt-3 space-y-1.5 text-sm text-slate-700">
            {(Object.keys(REASON_LABEL) as PromotionReason[]).map((r) => (
              <label key={r} className="flex items-center gap-2">
                <input type="checkbox" checked={reasons.includes(r)} disabled={locked || detected.includes(r)} onChange={() => change({ reasons: toggle(values.reasons, r) })} />
                {REASON_LABEL[r]}
              </label>
            ))}
          </div>
          <p className="mt-3 text-sm font-medium text-slate-700">Solicitar colaboración a</p>
          <div className="mt-1 flex flex-wrap gap-4 text-sm text-slate-700">
            {[
              ["pie", "Equipo PIE"],
              ["convivencia", "Convivencia Educativa"],
            ].map(([value, text]) => (
              <label key={value} className="flex items-center gap-2">
                <input type="checkbox" disabled={locked} checked={values.collaborators.includes(value)} onChange={() => change({ collaborators: toggle(values.collaborators, value) })} />
                {text}
              </label>
            ))}
          </div>
        </CardBody>
      </Card>

      {CASE_SECTIONS.map((section) => (
        <Card key={section.id} id={section.id} className="scroll-mt-20">
          <CardBody>
            <h2 className="text-base font-semibold text-slate-900">{section.title}</h2>
            {section.help && <p className="mt-1 text-xs text-slate-500">{section.help}</p>}
            {section.id === "asistencia" && (
              <div className="mt-3 space-y-1.5 text-sm text-slate-700">
                <p className="font-medium">Causas de la asistencia inferior al 85% (marcar una causa no decide la promoción)</p>
                {ATTENDANCE_CAUSES.map((c) => (
                  <label key={c.value} className="flex items-start gap-2">
                    <input type="checkbox" className="mt-0.5" disabled={locked} checked={values.causes.includes(c.value)} onChange={() => change({ causes: toggle(values.causes, c.value) })} />
                    {c.label}
                  </label>
                ))}
              </div>
            )}
            <div className="mt-3 space-y-3">
              {section.fields.map((f) => (
                <label key={f.key} className="block text-sm font-medium text-slate-700">
                  {f.label}{" "}
                  {(f.required || (f.requiredForAttendance && reasons.includes("asistencia"))) && <span className="text-accent-600">*</span>}
                  {f.type ? (
                    <Input className="mt-1" type={f.type === "date" ? "date" : "text"} disabled={locked} value={values.fields[f.key] ?? ""} onChange={(e) => field(f.key, e.target.value)} />
                  ) : (
                    <Textarea className="mt-1 min-h-16" rows={3} maxLength={3000} disabled={locked} value={values.fields[f.key] ?? ""} onChange={(e) => field(f.key, e.target.value)} />
                  )}
                </label>
              ))}
            </div>
          </CardBody>
        </Card>
      ))}

      <Card id="resolucion-detallada" className="scroll-mt-20">
        <CardBody>
          <h2 className="text-base font-semibold text-slate-900">Resolución fundada</h2>
          <p className="mt-1 text-xs text-slate-500">La plataforma no propone ni decide la situación final. La confirman Dirección o UTP.</p>
          <div className="mt-3 space-y-3">
            <label className="block text-sm font-medium text-slate-700">
              Decisión
              <Select className="mt-1" disabled={locked} value={values.decision ?? ""} onChange={(e) => change({ decision: (e.target.value || null) as FinalSituation | null })}>
                <option value="">Sin decisión (en análisis)</option>
                <option value="promovido">Autorizar la promoción</option>
                <option value="repitente">Repitencia</option>
              </Select>
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Fundamentos pedagógicos de la decisión adoptada <span className="text-accent-600">*</span>
              <Textarea className="mt-1" rows={6} maxLength={5000} disabled={locked} value={values.foundations} onChange={(e) => change({ foundations: e.target.value })} />
            </label>
          </div>

          {!locked && missing.length > 0 && (
            <div className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
              <p className="font-medium">Para confirmar falta:</p>
              <ul className="mt-1 list-disc pl-4">
                {missing.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-2">
            {!locked && (
              <Button type="button" variant="secondary" size="sm" disabled={!dirty} onClick={() => void save()}>
                <Save className="h-4 w-4" /> Guardar análisis
              </Button>
            )}
            {!locked && canConfirm && (
              <Button type="button" size="sm" disabled={dirty || missing.length > 0} onClick={() => void confirm()}>
                <CheckCircle2 className="h-4 w-4" /> Confirmar resolución
              </Button>
            )}
            {locked && canReopen && (
              <Button type="button" variant="secondary" size="sm" onClick={() => void reopen()}>
                <RotateCcw className="h-4 w-4" /> Deshacer resolución
              </Button>
            )}
          </div>
          {!locked && dirty && <p className="mt-2 text-xs text-slate-500">Hay cambios sin guardar.</p>}
          {message && <p className={`mt-2 text-xs ${message.error ? "text-red-700" : "text-emerald-700"}`}>{message.text}</p>}
        </CardBody>
      </Card>
    </fieldset>
  );
}
