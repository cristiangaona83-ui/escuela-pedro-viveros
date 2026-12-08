"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MessageSquarePlus, MessageSquareText } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Select, Textarea } from "@/components/ui/Field";
import { createClient } from "@/lib/supabase/client";
import { RECOMMENDATION_OPTIONS } from "@/lib/promotion";

const MAX = 600;

/** Recomendación opcional del Informe de Cierre. Vacía = el informe no lleva el apartado. */
export function RecommendationButton({
  studentId,
  studentName,
  academicYearId,
  recommendation,
}: {
  studentId: string;
  studentName: string;
  academicYearId: string;
  recommendation: string | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(recommendation ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSave() {
    setSaving(true);
    setError(null);
    const supabase = createClient();
    const { data: auth } = await supabase.auth.getUser();
    const value = text.trim();
    const { error: dbError } = value
      ? await supabase
          .from("year_end_recommendations")
          .upsert(
            { student_id: studentId, academic_year_id: academicYearId, recommendation: value, updated_by: auth.user?.id ?? null },
            { onConflict: "student_id,academic_year_id" }
          )
      : await supabase.from("year_end_recommendations").delete().eq("student_id", studentId).eq("academic_year_id", academicYearId);
    setSaving(false);
    if (dbError) {
      setError("No se pudo guardar la recomendación. Inténtalo de nuevo.");
      return;
    }
    await supabase.rpc("log_audit", {
      p_action: "registrar_recomendacion_cierre",
      p_module: "informes",
      p_entity: "year_end_recommendations",
      p_entity_id: studentId,
      p_details: { academic_year_id: academicYearId },
    });
    setOpen(false);
    router.refresh();
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setText(recommendation ?? "");
          setOpen(true);
        }}
        className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline"
      >
        {recommendation ? <MessageSquareText className="h-3.5 w-3.5" /> : <MessageSquarePlus className="h-3.5 w-3.5" />}
        {recommendation ? "Editar" : "Agregar"}
      </button>
      <Modal open={open} onClose={() => (!saving ? setOpen(false) : undefined)} title={`Recomendación — ${studentName}`} maxWidth="max-w-lg">
        <div className="space-y-3">
          <Select value="" onChange={(e) => e.target.value && setText(e.target.value)} aria-label="Textos sugeridos">
            <option value="">Elegir un texto sugerido (revísalo antes de guardar)</option>
            {RECOMMENDATION_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </Select>
          <Textarea rows={5} maxLength={MAX} value={text} onChange={(e) => setText(e.target.value)} aria-label="Recomendación para el próximo año escolar" />
          <p className="text-xs text-slate-400">
            {text.length}/{MAX} · La lee la familia: no incluyas antecedentes de salud, familiares ni socioemocionales. No reemplaza el plan de acompañamiento.
          </p>
          {error && <p className="text-xs text-red-700">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => setOpen(false)} disabled={saving}>
              Cancelar
            </Button>
            <Button type="button" size="sm" onClick={() => void handleSave()} disabled={saving}>
              {saving ? "Guardando…" : "Guardar"}
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
