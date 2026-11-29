"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Save, Eye, AlertCircle, CheckCircle2 } from "lucide-react";
import { Button, buttonClassName } from "@/components/ui/Button";
import { Card, CardBody } from "@/components/ui/Card";
import { Input, Textarea } from "@/components/ui/Field";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { EARLY_GUIDANCE, EARLY_PERIODS, EARLY_SCALE, EARLY_SYNTHESIS, type EarlySynthesisKey } from "@/config/early-personality";
import { earlyIndicatorIds, type EarlySectionView } from "@/lib/early-personality";
import type { EarlyPersonalityPeriod, EarlyPersonalityReportRow, EarlyPersonalityValue } from "@/types/database";

const TONE: Record<EarlyPersonalityValue, string> = {
  L: "border-emerald-500 bg-emerald-500 text-white",
  ML: "border-amber-500 bg-amber-500 text-white",
  NL: "border-rose-500 bg-rose-500 text-white",
  NO: "border-slate-500 bg-slate-500 text-white",
};

interface FormState {
  ratings: Record<string, EarlyPersonalityValue>;
  observations: Record<string, string>;
  texts: Record<EarlySynthesisKey, string>;
  reportDate: string;
  deliveryDate: string;
}

function toState(record: EarlyPersonalityReportRow | null): FormState {
  return {
    ratings: record?.ratings ?? {},
    observations: record?.group_observations ?? {},
    texts: {
      description: record?.description ?? "",
      strengths: record?.strengths ?? "",
      support_areas: record?.support_areas ?? "",
      family_suggestions: record?.family_suggestions ?? "",
      family_agreements: record?.family_agreements ?? "",
    },
    reportDate: record?.report_date ?? "",
    deliveryDate: record?.delivery_date ?? "",
  };
}

/** Comparación estable: el orden de las claves no cuenta y un texto vacío equivale a no tenerlo. */
function signature(s: FormState): string {
  const entries = (o: Record<string, string>) => Object.entries(o).filter(([, v]) => v).sort(([a], [b]) => a.localeCompare(b));
  return JSON.stringify([entries(s.ratings), entries(s.observations), entries(s.texts), s.reportDate, s.deliveryDate]);
}

/**
 * Registro del Informe de Personalidad de un niño(a) de Prekínder/Kínder para un
 * período. Escribe directo a Supabase con el cliente de sesión (RLS: dirección,
 * UTP y la educadora a cargo). La página lo monta con una `key` por niño(a) y
 * período, para que lo de un período nunca se guarde en otro.
 */
export function EarlyReportForm({
  studentId,
  academicYearId,
  courseId,
  period,
  sections,
  record,
}: {
  studentId: string;
  academicYearId: string;
  courseId: string;
  period: EarlyPersonalityPeriod;
  sections: EarlySectionView[];
  record: EarlyPersonalityReportRow | null;
}) {
  const router = useRouter();
  const [saved, setSaved] = useState<FormState>(() => toState(record));
  const [state, setState] = useState<FormState>(() => toState(record));
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  const ids = earlyIndicatorIds(sections);
  const filled = ids.filter((id) => state.ratings[id]).length;
  const dirty = signature(state) !== signature(saved);
  const pdfHref = `/plataforma/api/informes/personalidad-parvularia?student_id=${studentId}&year=${academicYearId}&periodo=${period}`;

  function update(patch: (prev: FormState) => FormState) {
    setMessage(null);
    setState(patch);
  }

  function setRating(id: string, value: EarlyPersonalityValue) {
    update((prev) => {
      const ratings = { ...prev.ratings };
      if (ratings[id] === value) delete ratings[id];
      else ratings[id] = value;
      return { ...prev, ratings };
    });
  }

  async function handleSave() {
    setSaving(true);
    setMessage(null);
    try {
      const supabase = createClient();
      const { data: auth } = await supabase.auth.getUser();
      const text = (key: EarlySynthesisKey) => state.texts[key].trim() || null;
      const { error } = await supabase.from("early_personality_reports").upsert(
        {
          student_id: studentId,
          academic_year_id: academicYearId,
          period,
          ratings: state.ratings,
          group_observations: state.observations,
          description: text("description"),
          strengths: text("strengths"),
          support_areas: text("support_areas"),
          family_suggestions: text("family_suggestions"),
          family_agreements: text("family_agreements"),
          report_date: state.reportDate || null,
          delivery_date: state.deliveryDate || null,
          updated_by: auth.user?.id ?? null,
        },
        { onConflict: "student_id,academic_year_id,period" }
      );
      if (error) throw error;
      await supabase.rpc("log_audit", {
        p_action: "registrar_informe_personalidad_parvularia",
        p_module: "informes",
        p_entity: "early_personality_reports",
        p_entity_id: studentId,
        p_details: { periodo: period, indicadores: filled },
      });
      setSaved(state);
      setMessage({ tone: "ok", text: "Informe guardado." });
      router.refresh();
    } catch (err) {
      console.error("[personalidad-parvularia] error al guardar", err);
      setMessage({ tone: "error", text: "No se pudo guardar. Revisa tu conexión e inténtalo de nuevo." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6 pb-24">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Período">
        {EARLY_PERIODS.map((p) => (
          <Link
            key={p.value}
            href={`/plataforma/informes/personalidad-parvularia/${courseId}/${studentId}?year=${academicYearId}&periodo=${p.value}`}
            aria-current={p.value === period ? "page" : undefined}
            onClick={(e) => {
              if (p.value !== period && dirty && !window.confirm("Hay cambios sin guardar. ¿Cambiar de período y descartarlos?")) e.preventDefault();
            }}
            className={buttonClassName(p.value === period ? "primary" : "secondary", "sm")}
          >
            {p.label}
          </Link>
        ))}
      </div>

      <Card>
        <CardBody className="space-y-3">
          <p className="text-xs text-slate-600">{EARLY_GUIDANCE.howTo}</p>
          <div className="grid gap-2 text-xs text-slate-600 sm:grid-cols-2">
            {EARLY_SCALE.map((s) => (
              <span key={s.value} className="flex items-start gap-2">
                <span className={cn("inline-flex h-5 min-w-8 items-center justify-center rounded px-1 text-[11px] font-semibold", TONE[s.value])}>{s.value}</span>
                <span>
                  <strong>{s.label}:</strong> {s.description}
                </span>
              </span>
            ))}
          </div>
          <details className="text-xs text-slate-600">
            <summary className="cursor-pointer font-medium text-brand-700">Recomendaciones de redacción y ejemplos</summary>
            <p className="mt-2">{EARLY_GUIDANCE.writing}</p>
            {EARLY_GUIDANCE.examples.map((ex) => (
              <p key={ex.level} className="mt-2">
                <strong>Ejemplo {ex.level}:</strong> “{ex.text}”
              </p>
            ))}
          </details>
          <div className="w-56">
            <label htmlFor="report_date" className="mb-1 block text-xs font-medium text-slate-500">Fecha del informe</label>
            <Input id="report_date" type="date" value={state.reportDate} onChange={(e) => update((p) => ({ ...p, reportDate: e.target.value }))} />
          </div>
        </CardBody>
      </Card>

      {sections.map((section) => (
        <section key={section.section}>
          <h2 className="rounded-lg bg-brand-700 px-3 py-2 text-sm font-semibold text-white">{section.section}</h2>
          <div className="mt-3 space-y-4">
            {section.groups.map(({ group, indicators, showObservations }) => (
              <Card key={group.id}>
                <CardBody className="space-y-1">
                  {group.title && <h3 className="pb-2 text-sm font-semibold text-brand-800">{group.title}</h3>}
                  {indicators.map((ind) => (
                    <div key={ind.id} className="flex flex-col gap-2 border-t border-slate-100 py-2 lg:flex-row lg:items-center lg:justify-between">
                      <p className="text-sm text-slate-700 lg:max-w-[65%]">{ind.text}</p>
                      <div className="flex shrink-0 gap-1" role="group" aria-label={ind.text}>
                        {EARLY_SCALE.map((s) => (
                          <button
                            key={s.value}
                            type="button"
                            title={s.label}
                            aria-pressed={state.ratings[ind.id] === s.value}
                            onClick={() => setRating(ind.id, s.value)}
                            className={cn(
                              "h-8 min-w-10 rounded-md border px-2 text-xs font-semibold transition-colors",
                              state.ratings[ind.id] === s.value ? TONE[s.value] : "border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:bg-slate-50"
                            )}
                          >
                            {s.value}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                  {showObservations && (
                    <div className="pt-2">
                      <label htmlFor={`obs-${group.id}`} className="mb-1 block text-xs font-medium text-slate-500">Observaciones</label>
                      <Textarea
                        id={`obs-${group.id}`}
                        rows={2}
                        maxLength={600}
                        value={state.observations[group.id] ?? ""}
                        onChange={(e) => update((p) => ({ ...p, observations: { ...p.observations, [group.id]: e.target.value } }))}
                      />
                    </div>
                  )}
                </CardBody>
              </Card>
            ))}
          </div>
        </section>
      ))}

      <section>
        <h2 className="rounded-lg bg-brand-700 px-3 py-2 text-sm font-semibold text-white">Síntesis y compromisos</h2>
        <Card className="mt-3">
          <CardBody className="space-y-4">
            {EARLY_SYNTHESIS.map((field) => (
              <div key={field.key}>
                <label htmlFor={field.key} className="mb-1 block text-sm font-medium text-slate-700">{field.label}</label>
                {field.hint && <p className="mb-1 text-xs text-slate-400">{field.hint}</p>}
                <Textarea
                  id={field.key}
                  rows={field.rows}
                  maxLength={1200}
                  value={state.texts[field.key]}
                  onChange={(e) => update((p) => ({ ...p, texts: { ...p.texts, [field.key]: e.target.value } }))}
                />
              </div>
            ))}
            <div className="w-56">
              <label htmlFor="delivery_date" className="mb-1 block text-sm font-medium text-slate-700">Fecha de entrega a la familia</label>
              <Input id="delivery_date" type="date" value={state.deliveryDate} onChange={(e) => update((p) => ({ ...p, deliveryDate: e.target.value }))} />
            </div>
          </CardBody>
        </Card>
      </section>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur lg:left-64">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-500">
            Indicadores:{" "}
            <strong>
              {filled}/{ids.length}
            </strong>
            {dirty && <span className="ml-2 font-medium text-amber-600">· Cambios sin guardar</span>}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            {message && (
              <span className={cn("inline-flex items-center gap-1 text-xs", message.tone === "ok" ? "text-emerald-700" : "text-red-700")}>
                {message.tone === "ok" ? <CheckCircle2 className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />} {message.text}
              </span>
            )}
            <a
              href={pdfHref}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClassName("secondary", "sm")}
              title={dirty ? "Guarda antes de ver el PDF para que incluya los últimos cambios" : "Ver el informe en PDF"}
            >
              <Eye className="h-4 w-4" /> Ver PDF
            </a>
            <Button type="button" size="sm" onClick={handleSave} disabled={saving || !dirty}>
              <Save className="h-4 w-4" /> {saving ? "Guardando…" : "Guardar"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
