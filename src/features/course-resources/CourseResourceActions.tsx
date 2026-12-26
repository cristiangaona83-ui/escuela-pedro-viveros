"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { deletePublicFile, pathFromPublicUrl } from "@/lib/supabase/storage";
import type { CourseResourceRow } from "@/types/database";

/** Ocultar/mostrar (reversible) o eliminar lo publicado en un curso. */
export function CourseResourceActions({ resource }: { resource: CourseResourceRow }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function togglePublished() {
    setLoading(true);
    const { error } = await createClient().from("course_resources").update({ published: !resource.published }).eq("id", resource.id);
    setLoading(false);
    if (error) window.alert("No pudimos guardar el cambio.");
    else router.refresh();
  }

  async function handleDelete() {
    if (!window.confirm(`¿Eliminar "${resource.title}"? Esta acción no se puede deshacer.`)) return;
    setLoading(true);
    const supabase = createClient();
    const { error } = await supabase.from("course_resources").delete().eq("id", resource.id);
    if (error) {
      setLoading(false);
      window.alert("No pudimos eliminarlo.");
      return;
    }
    await supabase.rpc("log_audit", { p_action: "eliminar_material_curso", p_module: "cursos", p_entity: "course_resources", p_details: { title: resource.title } });
    const path = resource.file_url ? pathFromPublicUrl(resource.file_url) : null;
    if (path) void deletePublicFile(path);
    setLoading(false);
    router.refresh();
  }

  const button = "inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 disabled:opacity-50";

  return (
    <div className="flex shrink-0 gap-1">
      <button type="button" onClick={togglePublished} disabled={loading} className={`${button} hover:bg-brand-50 hover:text-brand-700`} aria-label={resource.published ? `Ocultar ${resource.title}` : `Mostrar ${resource.title}`} title={resource.published ? "Ocultar de la página" : "Volver a mostrar"}>
        {resource.published ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
      </button>
      <button type="button" onClick={handleDelete} disabled={loading} className={`${button} hover:bg-red-50 hover:text-red-600`} aria-label={`Eliminar ${resource.title}`} title="Eliminar">
        <Trash2 className="h-4 w-4" />
      </button>
    </div>
  );
}
