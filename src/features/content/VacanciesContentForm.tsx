"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Save } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card, CardBody } from "@/components/ui/Card";
import { FormField, Input, Textarea } from "@/components/ui/Field";
import { createClient } from "@/lib/supabase/client";
import type { VacanciesContent } from "@/config/vacancies";

/** Edita el comunicado y los cupos públicos (school_config; RLS: Dirección y Superadmin). */
export function VacanciesContentForm({ content }: { content: VacanciesContent }) {
  const router = useRouter();
  const [form, setForm] = useState(content);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const update = (patch: Partial<VacanciesContent>) => {
    setSaved(false);
    setForm((prev) => ({ ...prev, ...patch }));
  };

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSaved(false);
    setSaving(true);
    const supabase = createClient();
    const { error: dbError } = await supabase
      .from("school_config")
      .upsert({ key: "cupos_publicos", value: form as unknown as Record<string, unknown>, is_public: true }, { onConflict: "key" });
    if (!dbError) {
      await supabase.rpc("log_audit", { p_action: "actualizar_contenido_sitio", p_module: "sitio-web", p_entity: "school_config", p_entity_id: "cupos_publicos" });
    }
    setSaving(false);
    if (dbError) {
      setError("No pudimos guardar. Solo Dirección y Superadmin pueden editar este contenido.");
      return;
    }
    setSaved(true);
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <Card>
        <CardBody className="space-y-4">
          <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
            <input type="checkbox" checked={form.published} onChange={(e) => update({ published: e.target.checked })} />
            Publicado (página y aviso en la portada)
          </label>
          <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
            <input type="checkbox" checked={form.showTable} onChange={(e) => update({ showTable: e.target.checked })} />
            Mostrar la tabla de cupos por curso
          </label>
          <FormField label="Cupos por sala" htmlFor="capacity" hint="Los cursos combinados comparten una sala." required>
            <Input id="capacity" type="number" min={1} max={60} required value={form.capacity} onChange={(e) => update({ capacity: Number(e.target.value) })} />
          </FormField>
          <FormField label="Título" htmlFor="title" required>
            <Input id="title" required value={form.title} onChange={(e) => update({ title: e.target.value })} />
          </FormField>
          <FormField label="Texto del comunicado" htmlFor="body" hint='Línea en blanco = párrafo nuevo. "## " = subtítulo. "* " = punto de lista.' required>
            <Textarea id="body" rows={18} required value={form.body} onChange={(e) => update({ body: e.target.value })} />
          </FormField>
        </CardBody>
      </Card>

      {error && (
        <p role="alert" className="flex items-center gap-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" /> {error}
        </p>
      )}
      {saved && (
        <p className="flex items-center gap-2 text-sm text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> Guardado y publicado.
        </p>
      )}
      <Button type="submit" disabled={saving}>
        <Save className="h-4 w-4" /> {saving ? "Guardando..." : "Guardar y publicar"}
      </Button>
    </form>
  );
}
