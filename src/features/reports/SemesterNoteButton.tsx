"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MessageSquarePlus, MessageSquareText } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Textarea } from "@/components/ui/Field";
import { createClient } from "@/lib/supabase/client";

const MAX = 600;

/** Observación opcional del Informe Semestral de un estudiante. Vacía = el informe no lleva el apartado. */
export function SemesterNoteButton({
  studentId,
  studentName,
  periodId,
  observation,
}: {
  studentId: string;
  studentName: string;
  periodId: string;
  observation: string | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(observation ?? "");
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
          .from("semester_report_notes")
          .upsert({ student_id: studentId, period_id: periodId, observation: value, updated_by: auth.user?.id ?? null }, { onConflict: "student_id,period_id" })
      : await supabase.from("semester_report_notes").delete().eq("student_id", studentId).eq("period_id", periodId);
    setSaving(false);
    if (dbError) {
      setError("No se pudo guardar la observación. Inténtalo de nuevo.");
      return;
    }
    await supabase.rpc("log_audit", {
      p_action: "registrar_observacion_semestral",
      p_module: "informes",
      p_entity: "semester_report_notes",
      p_entity_id: studentId,
      p_details: { period_id: periodId },
    });
    setOpen(false);
    router.refresh();
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setText(observation ?? "");
          setOpen(true);
        }}
        className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline"
      >
        {observation ? <MessageSquareText className="h-3.5 w-3.5" /> : <MessageSquarePlus className="h-3.5 w-3.5" />}
        {observation ? "Editar" : "Agregar"}
      </button>
      <Modal open={open} onClose={() => (!saving ? setOpen(false) : undefined)} title={`Observación — ${studentName}`} maxWidth="max-w-lg">
        <div className="space-y-3">
          <Textarea rows={6} maxLength={MAX} value={text} onChange={(e) => setText(e.target.value)} aria-label="Observación del informe semestral" />
          <p className="text-xs text-slate-400">
            {text.length}/{MAX} · Aparece en el Informe Semestral que recibe la familia. Déjala vacía para quitarla.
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
