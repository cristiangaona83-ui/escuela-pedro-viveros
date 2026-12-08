"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Plus, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card, CardBody } from "@/components/ui/Card";
import { FormField, Input, Textarea } from "@/components/ui/Field";
import { createClient } from "@/lib/supabase/client";
import { enrollmentDayLabel, type EnrollmentContent, type EnrollmentDay } from "@/config/enrollment";

const lines = (text: string) => text.split("\n").map((l) => l.trim()).filter(Boolean);

const FLAGS: { key: "sae" | "special" | "last"; label: string }[] = [
  { key: "sae", label: "Estudiantes nuevos SAE" },
  { key: "special", label: "Horario especial" },
  { key: "last", label: "Último día" },
];

/** Edita el banner, el informativo y el calendario de matrícula (school_config; RLS: Dirección y Superadmin). */
export function EnrollmentContentForm({ content }: { content: EnrollmentContent }) {
  const router = useRouter();
  const [form, setForm] = useState({
    ...content,
    bannerHighlights: content.bannerHighlights.join("\n"),
    indications: content.indications.join("\n"),
    documentGroups: content.documentGroups.map((g) => ({ title: g.title, items: g.items.join("\n") })),
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  type Form = typeof form;
  const update = (patch: Partial<Form>) => {
    setSaved(false);
    setForm((prev) => ({ ...prev, ...patch }));
  };
  const updateDay = (index: number, patch: Partial<EnrollmentDay>) =>
    update({ calendar: form.calendar.map((d, i) => (i === index ? { ...d, ...patch } : d)) });
  const updateGroup = (index: number, patch: Partial<Form["documentGroups"][number]>) =>
    update({ documentGroups: form.documentGroups.map((g, i) => (i === index ? { ...g, ...patch } : g)) });

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSaved(false);
    if (form.publishFrom && form.publishUntil && form.publishFrom > form.publishUntil) {
      setError("El término de la publicación debe ser posterior al inicio.");
      return;
    }
    if (form.calendar.some((d) => !d.date || !d.levels.trim() || !d.hours.trim())) {
      setError("Cada jornada del calendario necesita fecha, niveles y horario (o elimínala).");
      return;
    }

    setSaving(true);
    const value: EnrollmentContent = {
      ...form,
      bannerHighlights: lines(form.bannerHighlights),
      indications: lines(form.indications),
      documentGroups: form.documentGroups.map((g) => ({ title: g.title.trim(), items: lines(g.items) })).filter((g) => g.title || g.items.length),
      calendar: [...form.calendar].sort((a, b) => a.date.localeCompare(b.date)),
    };
    const supabase = createClient();
    const { error: dbError } = await supabase
      .from("school_config")
      .upsert({ key: "matricula_proceso", value: value as unknown as Record<string, unknown>, is_public: true }, { onConflict: "key" });
    if (!dbError) {
      await supabase.rpc("log_audit", { p_action: "actualizar_contenido_sitio", p_module: "sitio-web", p_entity: "school_config", p_entity_id: "matricula_proceso" });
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

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <Card>
        <CardBody className="space-y-4">
          {title("Banner de la portada")}
          <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
            <input type="checkbox" checked={form.bannerActive} onChange={(e) => update({ bannerActive: e.target.checked })} />
            Banner activado
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Se muestra desde" htmlFor="publishFrom" hint="Hora de Chile. Vacío = desde ya.">
              <Input id="publishFrom" type="date" value={form.publishFrom} onChange={(e) => update({ publishFrom: e.target.value })} />
            </FormField>
            <FormField label="Se muestra hasta (inclusive)" htmlFor="publishUntil" hint="Al terminar ese día se oculta solo.">
              <Input id="publishUntil" type="date" value={form.publishUntil} onChange={(e) => update({ publishUntil: e.target.value })} />
            </FormField>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Título" htmlFor="bannerTitle" required>
              <Input id="bannerTitle" required value={form.bannerTitle} onChange={(e) => update({ bannerTitle: e.target.value })} />
            </FormField>
            <FormField label="Subtítulo" htmlFor="bannerSubtitle">
              <Input id="bannerSubtitle" value={form.bannerSubtitle} onChange={(e) => update({ bannerSubtitle: e.target.value })} />
            </FormField>
          </div>
          <FormField label="Puntos destacados" htmlFor="bannerHighlights" hint="Uno por línea.">
            <Textarea id="bannerHighlights" rows={3} value={form.bannerHighlights} onChange={(e) => update({ bannerHighlights: e.target.value })} />
          </FormField>
          <FormField label="Texto del botón" htmlFor="bannerButton" required>
            <Input id="bannerButton" required value={form.bannerButton} onChange={(e) => update({ bannerButton: e.target.value })} />
          </FormField>
        </CardBody>
      </Card>

      <Card>
        <CardBody className="space-y-4">
          {title("Informativo")}
          <FormField label="Título" htmlFor="title" required>
            <Input id="title" required value={form.title} onChange={(e) => update({ title: e.target.value })} />
          </FormField>
          <FormField label="Introducción" htmlFor="intro">
            <Textarea id="intro" rows={4} value={form.intro} onChange={(e) => update({ intro: e.target.value })} />
          </FormField>
        </CardBody>
      </Card>

      <Card>
        <CardBody className="space-y-3">
          {title("Calendario de atención")}
          {form.calendar.map((d, i) => (
            <fieldset key={i} className="rounded-lg border border-slate-200 p-3">
              <legend className="px-1 text-xs font-semibold text-brand-700">{d.date ? enrollmentDayLabel(d.date) : "Nueva jornada"}</legend>
              <div className="grid gap-3 md:grid-cols-[170px_1fr_190px_auto]">
                <Input type="date" aria-label="Fecha" value={d.date} onChange={(e) => updateDay(i, { date: e.target.value })} />
                <Input aria-label="Niveles o cursos" placeholder="Niveles o cursos" value={d.levels} onChange={(e) => updateDay(i, { levels: e.target.value })} />
                <Input aria-label="Horario" placeholder="08:30 a 13:00 hrs." value={d.hours} onChange={(e) => updateDay(i, { hours: e.target.value })} />
                <button
                  type="button"
                  aria-label="Eliminar jornada"
                  title="Eliminar jornada"
                  onClick={() => update({ calendar: form.calendar.filter((_, j) => j !== i) })}
                  className="justify-self-start rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-red-50 hover:text-red-700"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
                {FLAGS.map((flag) => (
                  <label key={flag.key} className="flex items-center gap-1.5 text-xs text-slate-600">
                    <input type="checkbox" checked={d[flag.key]} onChange={(e) => updateDay(i, { [flag.key]: e.target.checked })} />
                    {flag.label}
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => update({ calendar: [...form.calendar, { date: "", levels: "", hours: "08:30 a 13:00 hrs.", sae: false, special: false, last: false }] })}
          >
            <Plus className="h-4 w-4" /> Agregar jornada
          </Button>
        </CardBody>
      </Card>

      <Card>
        <CardBody className="space-y-4">
          {title("Documentación requerida")}
          {form.documentGroups.map((g, i) => (
            <div key={i} className="space-y-2">
              <Input aria-label="Título del grupo" value={g.title} onChange={(e) => updateGroup(i, { title: e.target.value })} />
              <Textarea aria-label={`Documentos: ${g.title}`} rows={4} value={g.items} onChange={(e) => updateGroup(i, { items: e.target.value })} />
              <p className="text-xs text-slate-400">Un documento por línea. Si dejas vacíos el título y la lista, el grupo se elimina.</p>
            </div>
          ))}
          <Button type="button" variant="secondary" size="sm" onClick={() => update({ documentGroups: [...form.documentGroups, { title: "", items: "" }] })}>
            <Plus className="h-4 w-4" /> Agregar grupo
          </Button>
        </CardBody>
      </Card>

      <Card>
        <CardBody className="space-y-4">
          {title("Indicaciones y lugar")}
          <FormField label="Indicaciones importantes" htmlFor="indications" hint="Una por línea.">
            <Textarea id="indications" rows={9} value={form.indications} onChange={(e) => update({ indications: e.target.value })} />
          </FormField>
          <FormField label="Aviso destacado" htmlFor="notice">
            <Textarea id="notice" rows={2} value={form.notice} onChange={(e) => update({ notice: e.target.value })} />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Lugar" htmlFor="placeName">
              <Input id="placeName" value={form.placeName} onChange={(e) => update({ placeName: e.target.value })} />
            </FormField>
            <FormField label="Dirección" htmlFor="placeAddress">
              <Input id="placeAddress" value={form.placeAddress} onChange={(e) => update({ placeAddress: e.target.value })} />
            </FormField>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardBody className="space-y-4">
          {title("Persona responsable del proceso")}
          <FormField label="Encabezado" htmlFor="contactHeading" hint="Ej.: Encargada / Encargado del proceso de matrícula.">
            <Input id="contactHeading" value={form.contactHeading} onChange={(e) => update({ contactHeading: e.target.value })} />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Nombre" htmlFor="contactName" hint="Si lo dejas vacío, la tarjeta no se muestra.">
              <Input id="contactName" value={form.contactName} onChange={(e) => update({ contactName: e.target.value })} />
            </FormField>
            <FormField label="Cargo" htmlFor="contactRole">
              <Input id="contactRole" value={form.contactRole} onChange={(e) => update({ contactRole: e.target.value })} />
            </FormField>
          </div>
          <FormField label="Descripción" htmlFor="contactDescription">
            <Textarea id="contactDescription" rows={4} value={form.contactDescription} onChange={(e) => update({ contactDescription: e.target.value })} />
          </FormField>
          <FormField label="Lugar de atención" htmlFor="contactPlace">
            <Input id="contactPlace" value={form.contactPlace} onChange={(e) => update({ contactPlace: e.target.value })} />
          </FormField>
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
