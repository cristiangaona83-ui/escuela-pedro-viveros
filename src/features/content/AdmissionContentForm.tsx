"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Plus, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card, CardBody } from "@/components/ui/Card";
import { FormField, Input, Textarea } from "@/components/ui/Field";
import { createClient } from "@/lib/supabase/client";
import { safeHttpsUrl, type AdmissionContent, type AdmissionStage } from "@/config/admission";

const lines = (text: string) => text.split("\n").map((l) => l.trim()).filter(Boolean);

const LINKS = [
  { key: "applyUrl", label: "Solicitar una vacante (Anótate en la Lista)" },
  { key: "vacanciesUrl", label: "Consultar vacantes disponibles" },
  { key: "saeUrl", label: "Portal del Sistema de Admisión Escolar" },
  { key: "infoUrl", label: "Ficha del proceso de regularización" },
  { key: "supportUrl", label: "Consultas y soporte" },
] as const;

type TextKey = "contactTitle" | "title" | "subtitle" | "homeTitle" | "homeHighlight" | "homeButton" | "supportPhone" | "supportMobile" | "supportHours";

/** Edita la sección de Admisión (SAE / Anótate en la Lista). school_config; RLS: Dirección y Superadmin. */
export function AdmissionContentForm({ content }: { content: AdmissionContent }) {
  const router = useRouter();
  const [form, setForm] = useState({ ...content, year: String(content.year), important: content.important.join("\n") });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  type Form = typeof form;
  const update = (patch: Partial<Form>) => {
    setSaved(false);
    setForm((prev) => ({ ...prev, ...patch }));
  };
  const updateStage = (index: number, patch: Partial<AdmissionStage>) =>
    update({ stages: form.stages.map((s, i) => (i === index ? { ...s, ...patch } : s)) });
  const updateStep = (index: number, patch: Partial<Form["steps"][number]>) =>
    update({ steps: form.steps.map((s, i) => (i === index ? { ...s, ...patch } : s)) });

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSaved(false);
    const year = Number(form.year);
    if (!Number.isInteger(year) || year < 2026 || year > 2100) {
      setError("Escribe un año escolar válido.");
      return;
    }
    const badLink = LINKS.find((l) => !safeHttpsUrl(form[l.key]));
    if (badLink) {
      setError(`El enlace "${badLink.label}" debe ser una dirección que comience con https://`);
      return;
    }
    if (form.stages.some((s) => !s.date || !s.title.trim())) {
      setError("Cada etapa del calendario necesita fecha y título (o elimínala).");
      return;
    }
    if (form.stages.some((s) => s.endDate && s.endDate < s.date)) {
      setError("El último día de una etapa no puede ser anterior al primero.");
      return;
    }

    setSaving(true);
    const value: AdmissionContent = {
      ...form,
      year,
      important: lines(form.important),
      stages: [...form.stages].sort((a, b) => a.date.localeCompare(b.date)),
      steps: form.steps.filter((s) => s.title.trim() || s.text.trim()),
    };
    const supabase = createClient();
    const { error: dbError } = await supabase
      .from("school_config")
      .upsert({ key: "admision_sae", value: value as unknown as Record<string, unknown>, is_public: true }, { onConflict: "key" });
    if (!dbError) {
      await supabase.rpc("log_audit", { p_action: "actualizar_contenido_sitio", p_module: "sitio-web", p_entity: "school_config", p_entity_id: "admision_sae" });
    }
    setSaving(false);
    if (dbError) {
      setError("No pudimos guardar. Solo Dirección y Superadmin pueden editar este contenido.");
      return;
    }
    setSaved(true);
    router.refresh();
  }

  const title = (text: string) => <h2 className="font-semibold text-slate-900">{text}</h2>;
  const check = (key: "published" | "showImportant" | "showHomeAccess", label: string) => (
    <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
      <input type="checkbox" checked={form[key]} onChange={(e) => update({ [key]: e.target.checked })} />
      {label}
    </label>
  );
  const field = (key: TextKey, label: string, hint?: string) => (
    <FormField label={label} htmlFor={key} hint={hint}>
      <Input id={key} value={form[key]} onChange={(e) => update({ [key]: e.target.value })} />
    </FormField>
  );

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <Card>
        <CardBody className="space-y-4">
          {title("Publicación")}
          {check("published", "Sección de Admisión publicada")}
          {check("showHomeAccess", "Mostrar el acceso en la portada")}
          {check("showImportant", "Mostrar el recuadro de consideraciones importantes")}
        </CardBody>
      </Card>

      <Card>
        <CardBody className="space-y-4">
          {title("Encabezado y textos")}
          <p className="text-xs text-slate-500">Donde escribas {"{año}"} aparecerá el año escolar de abajo.</p>
          <FormField label="Año escolar del proceso" htmlFor="year" required>
            <Input id="year" type="number" value={form.year} onChange={(e) => update({ year: e.target.value })} />
          </FormField>
          {field("title", "Título")}
          {field("subtitle", "Subtítulo")}
          <FormField label="Introducción" htmlFor="intro" hint="Un párrafo por línea.">
            <Textarea id="intro" rows={6} value={form.intro} onChange={(e) => update({ intro: e.target.value })} />
          </FormField>
        </CardBody>
      </Card>

      <Card>
        <CardBody className="space-y-3">
          {title("Calendario de regularización")}
          {form.stages.map((s, i) => (
            <fieldset key={i} className="space-y-2 rounded-lg border border-slate-200 p-3">
              <legend className="px-1 text-xs font-semibold text-brand-700">Etapa {i + 1}</legend>
              <div className="grid gap-2 md:grid-cols-[160px_160px_1fr_auto]">
                <Input type="date" aria-label="Primer día de la etapa" value={s.date} onChange={(e) => updateStage(i, { date: e.target.value })} />
                <Input
                  type="date"
                  aria-label="Último día de la etapa (opcional)"
                  title="Último día (opcional)"
                  value={s.endDate ?? ""}
                  disabled={s.openEnded}
                  onChange={(e) => updateStage(i, { endDate: e.target.value })}
                />
                <Input aria-label="Título de la etapa" value={s.title} onChange={(e) => updateStage(i, { title: e.target.value })} />
                <button
                  type="button"
                  aria-label="Eliminar etapa"
                  title="Eliminar etapa"
                  onClick={() => update({ stages: form.stages.filter((_, j) => j !== i) })}
                  className="justify-self-start rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-red-50 hover:text-red-700"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <Textarea aria-label="Descripción de la etapa" rows={3} value={s.text} onChange={(e) => updateStage(i, { text: e.target.value })} />
              <label className="flex items-center gap-1.5 text-xs text-slate-600">
                <input type="checkbox" checked={s.featured} onChange={(e) => updateStage(i, { featured: e.target.checked })} />
                Destacar esta etapa
              </label>
              <label className="flex items-center gap-1.5 text-xs text-slate-600">
                <input type="checkbox" checked={Boolean(s.openEnded)} onChange={(e) => updateStage(i, { openEnded: e.target.checked })} />
                Plazo abierto (se muestra como “Desde el…”)
              </label>
            </fieldset>
          ))}
          <Button type="button" variant="secondary" size="sm" onClick={() => update({ stages: [...form.stages, { date: "", title: "", text: "", featured: false }] })}>
            <Plus className="h-4 w-4" /> Agregar etapa
          </Button>
          <FormField label="Fuente oficial (bajo el calendario)" htmlFor="source">
            <Textarea id="source" rows={2} value={form.source} onChange={(e) => update({ source: e.target.value })} />
          </FormField>
        </CardBody>
      </Card>

      <Card>
        <CardBody className="space-y-3">
          {title("Pasos de Anótate en la Lista")}
          {form.steps.map((s, i) => (
            <div key={i} className="space-y-2">
              <Input aria-label={`Título del paso ${i + 1}`} value={s.title} onChange={(e) => updateStep(i, { title: e.target.value })} />
              <Textarea aria-label={`Descripción del paso ${i + 1}`} rows={2} value={s.text} onChange={(e) => updateStep(i, { text: e.target.value })} />
            </div>
          ))}
        </CardBody>
      </Card>

      <Card>
        <CardBody className="space-y-4">
          {title("Avisos, encargada y enlaces")}
          <FormField label="Consideraciones importantes" htmlFor="important" hint="Una por línea.">
            <Textarea id="important" rows={9} value={form.important} onChange={(e) => update({ important: e.target.value })} />
          </FormField>
          {field("contactTitle", "Título de la tarjeta de la persona encargada")}
          <FormField label="Texto de la persona encargada" htmlFor="contactDescription" hint="Nombre, cargo y lugar de atención se editan en Sitio web → Matrícula.">
            <Textarea id="contactDescription" rows={3} value={form.contactDescription} onChange={(e) => update({ contactDescription: e.target.value })} />
          </FormField>
          {LINKS.map((l) => (
            <FormField key={l.key} label={l.label} htmlFor={l.key}>
              <Input id={l.key} type="url" value={form[l.key]} onChange={(e) => update({ [l.key]: e.target.value })} />
            </FormField>
          ))}
          <div className="grid gap-4 sm:grid-cols-2">
            {field("supportPhone", "Teléfono Ayuda Mineduc")}
            {field("supportMobile", "Teléfono desde celulares")}
          </div>
          {field("supportHours", "Horario de atención telefónica")}
        </CardBody>
      </Card>

      <Card>
        <CardBody className="space-y-4">
          {title("Acceso en la portada")}
          {field("homeTitle", "Título")}
          <FormField label="Descripción" htmlFor="homeText">
            <Textarea id="homeText" rows={2} value={form.homeText} onChange={(e) => update({ homeText: e.target.value })} />
          </FormField>
          {field("homeHighlight", "Fecha destacada", "Actualízala si cambias el calendario.")}
          {field("homeButton", "Texto del botón")}
        </CardBody>
      </Card>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={saving}>
          <Save className="h-4 w-4" /> {saving ? "Guardando…" : "Guardar cambios"}
        </Button>
        {error && (
          <p role="alert" className="flex items-center gap-2 text-sm text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" /> {error}
          </p>
        )}
        {saved && (
          <p role="status" className="flex items-center gap-2 text-sm text-emerald-700">
            <CheckCircle2 className="h-4 w-4 shrink-0" /> Guardado. Ya está publicado.
          </p>
        )}
      </div>
    </form>
  );
}
