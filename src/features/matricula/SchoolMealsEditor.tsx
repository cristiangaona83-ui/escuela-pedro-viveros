"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { createClient } from "@/lib/supabase/client";
import { mealsAnswered, type MealsData } from "@/lib/meals";
import { MealsFields } from "./MealsFields";

/** Consulta y corrección de la alimentación escolar de una matrícula (Inspectoría). El botón aparece solo si algo cambió. */
export function SchoolMealsEditor({ enrollmentId, initial }: { enrollmentId: string; initial: MealsData }) {
  const router = useRouter();
  const [saved, setSaved] = useState<MealsData>(initial);
  const [value, setValue] = useState<MealsData>(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const changed = JSON.stringify(value) !== JSON.stringify(saved);

  async function save() {
    setSaving(true);
    setError(false);
    const { error: rpcError } = await createClient().rpc("set_enrollment_school_meals", { p_enrollment_id: enrollmentId, p: { ...value } });
    setSaving(false);
    if (rpcError) {
      console.error("[alimentacion] no se pudo guardar", rpcError.message);
      setError(true);
      return;
    }
    setSaved(value);
    router.refresh();
  }

  return (
    <div className="space-y-3">
      {!mealsAnswered(saved) && <p className="rounded-lg bg-slate-100 px-3.5 py-2 text-xs text-slate-600">Sin información registrada: no se asume ninguna respuesta.</p>}
      <MealsFields value={value} onChange={setValue} />
      <div className="flex flex-wrap items-center gap-3">
        {changed && (
          <Button type="button" size="sm" onClick={save} disabled={saving}>
            {saving ? "Guardando…" : "Guardar"}
          </Button>
        )}
        {error && <p className="text-xs text-red-700">No se pudo guardar. Inténtalo de nuevo.</p>}
      </div>
    </div>
  );
}
