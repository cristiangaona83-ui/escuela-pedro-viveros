"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, UploadCloud } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { FormField, Input, Select, Textarea } from "@/components/ui/Field";
import { createClient } from "@/lib/supabase/client";
import { uploadPublicFile, FileValidationError } from "@/lib/supabase/storage";
import { RESOURCE_CATEGORIES, type ResourceCategory } from "@/config/course-resources";

export function CourseResourceForm({ courses }: { courses: { id: string; name: string }[] }) {
  const router = useRouter();
  const [courseId, setCourseId] = useState(courses[0]?.id ?? "");
  const [category, setCategory] = useState<ResourceCategory>("utiles");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // Se guarda antes de los `await`: después React ya no entrega el formulario.
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    const file = form.get("file") as File | null;
    const description = String(form.get("description") || "").trim();
    setError(null);
    setSaved(null);
    if ((!file || file.size === 0) && !description) {
      setError("Adjunta un archivo o escribe el texto a publicar.");
      return;
    }

    setSaving(true);
    let fileUrl: string | null = null;
    try {
      if (file && file.size > 0) fileUrl = await uploadPublicFile("cursos", file, "case_attachment");
    } catch (uploadError) {
      setSaving(false);
      setError(uploadError instanceof FileValidationError ? uploadError.message : "No pudimos subir el archivo.");
      return;
    }

    const title = String(form.get("title") || "").trim() || RESOURCE_CATEGORIES[category];
    const supabase = createClient();
    const { error: dbError } = await supabase
      .from("course_resources")
      .insert({ course_id: courseId, category, title, description: description || null, file_url: fileUrl });
    if (!dbError) {
      await supabase.rpc("log_audit", { p_action: "publicar_material_curso", p_module: "cursos", p_entity: "course_resources", p_details: { title } });
    }
    setSaving(false);
    if (dbError) {
      setError("No pudimos publicar. Solo Dirección, UTP y Superadmin pueden hacerlo.");
      return;
    }
    formEl.reset();
    setSaved(`Publicado en ${courses.find((c) => c.id === courseId)?.name}.`);
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <FormField label="Curso" htmlFor="course" required>
        <Select id="course" value={courseId} onChange={(e) => setCourseId(e.target.value)}>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      </FormField>
      <FormField label="Tipo" htmlFor="category" required>
        <Select id="category" value={category} onChange={(e) => setCategory(e.target.value as ResourceCategory)}>
          {Object.entries(RESOURCE_CATEGORIES).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </FormField>
      <FormField label="Archivo" htmlFor="file" hint="PDF, Word o imagen. Máximo 15 MB. Sin nombres de estudiantes: queda público.">
        <Input id="file" name="file" type="file" accept=".pdf,.docx,.jpg,.jpeg,.png" />
      </FormField>
      <FormField label="Título" htmlFor="title" hint="Opcional. Si lo dejas vacío se usa el tipo.">
        <Input id="title" name="title" maxLength={120} />
      </FormField>
      <FormField label="Texto" htmlFor="description" hint="Opcional si adjuntas un archivo.">
        <Textarea id="description" name="description" rows={4} />
      </FormField>

      {error && (
        <p role="alert" className="flex items-center gap-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" /> {error}
        </p>
      )}
      {saved && (
        <p className="flex items-center gap-2 text-sm text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> {saved}
        </p>
      )}
      <Button type="submit" size="sm" disabled={saving}>
        <UploadCloud className="h-4 w-4" /> {saving ? "Publicando…" : "Publicar"}
      </Button>
    </form>
  );
}
